"""WhatsApp (OpenWA) session management and inbound message simulation."""

import logging
import uuid
from datetime import datetime
from typing import Any, Dict, List, Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import and_, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.auth.jwt import get_current_user
from src.config.settings import settings as app_settings
from src.database.connection import get_db
from src.database.models import Tenant, WhatsAppSession
from src.services.openwa_client import OpenWAClient
from src.services.queue_service import execute_inbound_message

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/whatsapp", tags=["whatsapp"])


class SessionCreateRequest(BaseModel):
    session_id: Optional[str] = None
    phone_number: Optional[str] = None


class SimulateMessageRequest(BaseModel):
    message: str
    from_number: str = "15550109999@c.us"
    session_id: Optional[str] = None
    send_via_openwa: bool = False


class SendTemplateRequest(BaseModel):
    conversation_id: Optional[str] = None
    to: Optional[str] = None
    template_name: str
    language_code: str = "en_US"
    body_params: List[str] = []
    preview_text: str = ""


class CreateTemplateRequest(BaseModel):
    name: str
    category: str = "UTILITY"
    language: str = "en_US"
    header_text: str = ""
    body_text: str
    footer_text: str = ""


class AgentSetupRequest(BaseModel):
    workflow_name: str
    description: str = ""
    api_url: str
    api_key: str = ""
    fields: str = "name, brand, category, price, availability"
    template_name: str = ""
    template_header: str = "Product & Stock Details"
    template_body: str = ""
    template_footer: str = "Reply for more options"
    activate: bool = True


CUSTOM_TEMPLATES: Dict[str, Dict[str, Any]] = {}


def _normalize_template_name(raw: str) -> str:
    import re
    cleaned = re.sub(r"[^a-z0-9_]+", "_", (raw or "").strip().lower()).strip("_")
    return cleaned or f"custom_template_{uuid.uuid4().hex[:6]}"


DATASOURCE_QUESTIONS = [
    {
        "id": "api_url",
        "question": "Where should the agent fetch data from? (Enter your REST API URL)",
        "placeholder": "http://127.0.0.1:8000/api/v1/whatsapp/catalog/products",
        "required": True,
    },
    {
        "id": "api_key",
        "question": "How do you authenticate with this API? (Bearer token or leave blank if public)",
        "placeholder": "Optional Bearer token / API key",
        "required": False,
    },
    {
        "id": "fields",
        "question": "What fields does your API return that customers ask about?",
        "placeholder": "name, brand, category, price, availability",
        "required": True,
    },
    {
        "id": "template_body",
        "question": "What WhatsApp template message should be created for replies? (Use {{1}}, {{2}} for variables)",
        "placeholder": "Hi {{1}}, {{2}} is available at {{3}}.",
        "required": False,
    },
]


SAMPLE_CATALOG = [
    {"sku": "LAP-APL-14", "name": "MacBook Pro 14 M4", "brand": "Apple", "category": "Laptops", "price": 1599, "currency": "USD", "in_stock": True, "stock_qty": 12},
    {"sku": "LAP-DEL-15", "name": "Dell XPS 15 OLED", "brand": "Dell", "category": "Laptops", "price": 1449, "currency": "USD", "in_stock": True, "stock_qty": 7},
    {"sku": "LAP-ASU-16", "name": "ASUS ROG Zephyrus G16", "brand": "ASUS", "category": "Gaming Laptops", "price": 1899, "currency": "USD", "in_stock": False, "stock_qty": 0},
    {"sku": "PHN-APL-16", "name": "iPhone 16 Pro 256GB", "brand": "Apple", "category": "Smartphones", "price": 1099, "currency": "USD", "in_stock": True, "stock_qty": 24},
    {"sku": "PHN-SAM-25", "name": "Samsung Galaxy S25 Ultra", "brand": "Samsung", "category": "Smartphones", "price": 1199, "currency": "USD", "in_stock": True, "stock_qty": 15},
    {"sku": "AUD-SNY-M5", "name": "Sony WH-1000XM5", "brand": "Sony", "category": "Audio", "price": 349, "currency": "USD", "in_stock": True, "stock_qty": 30},
]

BUILTIN_TEMPLATES = [
    {
        "name": "hello_world",
        "language": "en_US",
        "category": "UTILITY",
        "status": "APPROVED",
        "components": [
            {"type": "HEADER", "format": "TEXT", "text": "Welcome"},
            {"type": "BODY", "text": "Welcome and congratulations! This message demonstrates your ability to send a WhatsApp message notification from the Cloud API."},
            {"type": "FOOTER", "text": "WhatsApp Business Platform"},
        ],
    },
    {
        "name": "product_availability",
        "language": "en_US",
        "category": "MARKETING",
        "status": "APPROVED",
        "components": [
            {"type": "HEADER", "format": "TEXT", "text": "Product Stock & Price"},
            {"type": "BODY", "text": "Hi {{1}}, {{2}} ({{3}}) is currently {{4}} at {{5}}."},
            {"type": "FOOTER", "text": "Reply to reserve or ask about other brands."},
            {"type": "BUTTONS", "buttons": [{"type": "QUICK_REPLY", "text": "Order now"}, {"type": "QUICK_REPLY", "text": "See alternatives"}]},
        ],
    },
    {
        "name": "order_status_update",
        "language": "en_US",
        "category": "UTILITY",
        "status": "APPROVED",
        "components": [
            {"type": "HEADER", "format": "TEXT", "text": "Order Update"},
            {"type": "BODY", "text": "Hello {{1}}, your order {{2}} is currently {{3}}."},
            {"type": "FOOTER", "text": "IntraFlow Support"},
        ],
    },
    {
        "name": "shipping_dispatched",
        "language": "en_US",
        "category": "UTILITY",
        "status": "APPROVED",
        "components": [
            {"type": "HEADER", "format": "TEXT", "text": "Order Shipped"},
            {"type": "BODY", "text": "Good news {{1}}! Order {{2}} has shipped via {{3}}. Tracking ID: {{4}}."},
            {"type": "FOOTER", "text": "Reply HELP if you need delivery assistance."},
        ],
    },
    {
        "name": "appointment_confirmation",
        "language": "en_US",
        "category": "UTILITY",
        "status": "APPROVED",
        "components": [
            {"type": "HEADER", "format": "TEXT", "text": "Appointment Confirmed"},
            {"type": "BODY", "text": "Hi {{1}}, your appointment with {{2}} is confirmed for {{3}} at {{4}}."},
            {"type": "FOOTER", "text": "Reply RESCHEDULE to change time."},
            {"type": "BUTTONS", "buttons": [{"type": "QUICK_REPLY", "text": "Confirm"}, {"type": "QUICK_REPLY", "text": "Reschedule"}]},
        ],
    },
    {
        "name": "payment_reminder",
        "language": "en_US",
        "category": "UTILITY",
        "status": "APPROVED",
        "components": [
            {"type": "HEADER", "format": "TEXT", "text": "Payment Reminder"},
            {"type": "BODY", "text": "Hello {{1}}, a payment of {{2}} for invoice {{3}} is due on {{4}}."},
            {"type": "FOOTER", "text": "Thank you for your business."},
        ],
    },
    {
        "name": "lead_welcome",
        "language": "en_US",
        "category": "MARKETING",
        "status": "APPROVED",
        "components": [
            {"type": "HEADER", "format": "TEXT", "text": "Thanks for reaching out"},
            {"type": "BODY", "text": "Hi {{1}}, thanks for your interest in {{2}}. Would you like pricing or a quick demo?"},
            {"type": "FOOTER", "text": "Reply anytime to chat with our team."},
            {"type": "BUTTONS", "buttons": [{"type": "QUICK_REPLY", "text": "Get pricing"}, {"type": "QUICK_REPLY", "text": "Book a call"}]},
        ],
    },
    {
        "name": "support_ticket_created",
        "language": "en_US",
        "category": "UTILITY",
        "status": "APPROVED",
        "components": [
            {"type": "HEADER", "format": "TEXT", "text": "Support Ticket Logged"},
            {"type": "BODY", "text": "Hi {{1}}, we logged ticket {{2}} for '{{3}}'. An agent will respond within {{4}}."},
            {"type": "FOOTER", "text": "IntraFlow Support Desk"},
        ],
    },
    {
        "name": "manish_traders_contact_card",
        "language": "en_US",
        "category": "UTILITY",
        "status": "APPROVED",
        "components": [
            {"type": "HEADER", "format": "TEXT", "text": "Manish Traders — Shop & Contact"},
            {
                "type": "BODY",
                "text": "{{1}}\n\nThank you for contacting Manish Traders! We appreciate your visit.",
            },
            {"type": "FOOTER", "text": "Mobile Displays, Parts & Repair Machines"},
            {
                "type": "BUTTONS",
                "buttons": [
                    {"type": "PHONE_NUMBER", "text": "Call Me", "phone_number": "+918305486161"},
                    {
                        "type": "URL",
                        "text": "Locate Me",
                        "url": "https://maps.google.com/?q=Manish+Traders+Chaitanya+Market+Ghora+Nakkas+Bhopal",
                    },
                ],
            },
        ],
    },
]


def _serialize_session(row: WhatsAppSession, extra: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    payload = {
        "id": str(row.id),
        "tenant_id": str(row.tenant_id),
        "session_id": row.session_id,
        "phone_number": row.phone_number or "",
        "status": row.status or "disconnected",
        "qr_code": row.qr_code,
        "last_connected_at": row.connected_at.isoformat() if row.connected_at else None,
        "created_at": row.created_at.isoformat() if row.created_at else None,
    }
    if extra:
        payload.update(extra)
    return payload


def _openwa_error_message(exc: Exception) -> str:
    response = getattr(exc, "response", None)
    status_code = getattr(response, "status_code", None)
    if status_code in {401, 403}:
        return "WhatsApp gateway authentication is not configured. Ask the platform administrator to set the OpenWA API key, then retry."
    return "WhatsApp gateway is temporarily unavailable. Check the provider service and try again."


@router.get("/sessions")
async def list_sessions(
    current_user: Dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> List[Dict[str, Any]]:
    """List WhatsApp sessions for the authenticated tenant, synced with live OpenWA status."""
    import httpx

    tenant_id = UUID(current_user["tenant_id"])
    res = await db.execute(
        select(WhatsAppSession)
        .where(WhatsAppSession.tenant_id == tenant_id)
        .order_by(WhatsAppSession.created_at.desc())
    )
    rows = list(res.scalars().all())
    openwa_rows = [r for r in rows if r.session_id and not r.session_id.isdigit()]
    if openwa_rows:
        try:
            client = OpenWAClient()
            async with httpx.AsyncClient(timeout=4.0) as http:
                live_resp = await http.get(f"{client.base_url}/sessions", headers=client.headers)
                if live_resp.status_code < 400:
                    raw = live_resp.json()
                    items = raw.get("data") if isinstance(raw, dict) else (raw if isinstance(raw, list) else [])
                    by_name = {
                        str(it.get("name") or it.get("id") or ""): it
                        for it in items
                        if isinstance(it, dict)
                    }
                    changed = False
                    for r in openwa_rows:
                        it = by_name.get(r.session_id)
                        if it is None:
                            if r.status == "connected":
                                r.status = "disconnected"
                                changed = True
                            continue
                        st = str(it.get("status") or "").lower()
                        mapped = "connected" if st in {"ready", "connected", "authenticated"} else (
                            "pending_qr" if st in {"qr_ready", "initializing", "authenticating", "created"} else "disconnected"
                        )
                        if r.status != mapped:
                            r.status = mapped
                            if mapped != "connected":
                                r.qr_code = None
                            changed = True
                        if it.get("phone") and r.phone_number != it.get("phone"):
                            r.phone_number = it.get("phone")
                            changed = True
                    if changed:
                        await db.commit()
        except Exception:
            pass
    return [_serialize_session(row) for row in rows]


@router.post("/sessions", status_code=status.HTTP_201_CREATED)
async def create_session(
    request: SessionCreateRequest,
    current_user: Dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Dict[str, Any]:
    """Create a WhatsApp session and attempt to initialize it with OpenWA."""
    tenant_id = UUID(current_user["tenant_id"])
    tenant = await db.get(Tenant, tenant_id)
    if tenant is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workspace not found")

    if tenant.max_whatsapp_sessions is not None:
        existing_count = int(
            (
                await db.execute(
                    select(func.count()).select_from(WhatsAppSession).where(WhatsAppSession.tenant_id == tenant_id)
                )
            ).scalar_one()
        )
        if existing_count >= tenant.max_whatsapp_sessions:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Your plan allows {tenant.max_whatsapp_sessions} WhatsApp session(s).",
            )

    session_id = (request.session_id or f"wa-{tenant.slug}-{uuid.uuid4().hex[:6]}").strip()
    existing = await db.execute(select(WhatsAppSession).where(WhatsAppSession.session_id == session_id))
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Session ID already exists.")

    row = WhatsAppSession(
        tenant_id=tenant_id,
        session_id=session_id,
        phone_number=request.phone_number,
        status="pending_qr",
    )

    openwa_reachable = False
    openwa_note = ""
    try:
        client = OpenWAClient()
        resp = await client.start_session(session_id)
        openwa_reachable = True
        if isinstance(resp, dict):
            row.qr_code = resp.get("qr") or resp.get("qrCode")
            if resp.get("connected") or resp.get("status") == "connected":
                row.status = "connected"
                row.connected_at = datetime.utcnow()
    except Exception as exc:
        openwa_note = _openwa_error_message(exc)
        logger.info("OpenWA start_session skipped for %s: %s", session_id, type(exc).__name__)

    db.add(row)
    await db.commit()
    await db.refresh(row)
    return _serialize_session(row, {"openwa_reachable": openwa_reachable, "note": openwa_note})


@router.get("/sessions/{session_id}/status")
async def get_session_status(
    session_id: str,
    current_user: Dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Dict[str, Any]:
    """Check live OpenWA status/QR for a session and update local state."""
    tenant_id = UUID(current_user["tenant_id"])
    res = await db.execute(
        select(WhatsAppSession).where(
            and_(WhatsAppSession.session_id == session_id, WhatsAppSession.tenant_id == tenant_id)
        )
    )
    row = res.scalar_one_or_none()
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="WhatsApp session not found")

    openwa_reachable = False
    openwa_note = ""
    try:
        client = OpenWAClient()
        live = await client.get_session_status(session_id)
        openwa_reachable = True
        if isinstance(live, dict):
            state = str(live.get("status") or live.get("state") or "").lower()
            if state in {"connected", "ready", "authenticated"}:
                row.status = "connected"
                row.connected_at = datetime.utcnow()
                row.qr_code = None
            elif state in {"qr_ready", "initializing", "authenticating", "created"}:
                row.status = "pending_qr"
            qr_val = live.get("qrCode") or live.get("qr")
            if not qr_val and state == "qr_ready":
                try:
                    qr_resp = await client.get_qr_code(session_id)
                    qr_val = (qr_resp or {}).get("qrCode") or (qr_resp or {}).get("qr")
                except Exception:
                    pass
            if qr_val:
                row.status = "pending_qr"
                row.qr_code = qr_val
            if live.get("phone") or live.get("phoneNumber"):
                row.phone_number = live.get("phone") or live.get("phoneNumber")
            await db.commit()
            await db.refresh(row)
    except Exception as exc:
        openwa_note = _openwa_error_message(exc)

    return _serialize_session(row, {"openwa_reachable": openwa_reachable, "note": openwa_note})


@router.post("/sessions/{session_id}/qr")
async def start_and_fetch_session_qr(
    session_id: str,
    current_user: Dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Dict[str, Any]:
    """Start an OpenWA session if needed and return the current scannable QR code."""
    tenant_id = UUID(current_user["tenant_id"])
    res = await db.execute(
        select(WhatsAppSession).where(
            and_(WhatsAppSession.session_id == session_id, WhatsAppSession.tenant_id == tenant_id)
        )
    )
    row = res.scalar_one_or_none()
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="WhatsApp session not found")

    client = OpenWAClient()
    openwa_reachable = False
    openwa_note = ""
    try:
        start_resp = await client.start_session(session_id)
        openwa_reachable = True
        state = str((start_resp or {}).get("status") or "").lower()
        if state in {"connected", "ready", "authenticated"}:
            row.status = "connected"
            row.connected_at = datetime.utcnow()
            row.qr_code = None
            if start_resp.get("phone"):
                row.phone_number = start_resp.get("phone")
        else:
            row.status = "pending_qr"
            try:
                qr_resp = await client.get_qr_code(session_id)
                qr_val = (qr_resp or {}).get("qrCode") or (qr_resp or {}).get("qr")
                if qr_val:
                    row.qr_code = qr_val
            except Exception as qr_exc:
                openwa_note = "Session is starting. Refresh the QR in a few seconds."
                logger.info("OpenWA QR not ready for %s: %s", session_id, type(qr_exc).__name__)
        await db.commit()
        await db.refresh(row)
    except Exception as exc:
        openwa_note = _openwa_error_message(exc)
        logger.info("OpenWA QR request failed for %s: %s", session_id, type(exc).__name__)

    return _serialize_session(row, {"openwa_reachable": openwa_reachable, "note": openwa_note})


@router.delete("/sessions/{session_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_session(
    session_id: str,
    current_user: Dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Disconnect and delete a WhatsApp session."""
    tenant_id = UUID(current_user["tenant_id"])
    res = await db.execute(
        select(WhatsAppSession).where(
            and_(WhatsAppSession.session_id == session_id, WhatsAppSession.tenant_id == tenant_id)
        )
    )
    row = res.scalar_one_or_none()
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="WhatsApp session not found")

    try:
        await OpenWAClient().logout_session(session_id)
    except Exception:
        pass

    await db.delete(row)
    await db.commit()
    return None


@router.post("/simulate")
async def simulate_inbound_message(
    request: SimulateMessageRequest,
    current_user: Dict = Depends(get_current_user),
) -> Dict[str, Any]:
    """Run an inbound WhatsApp message through the full Parent Agent -> Workflow/Agent pipeline."""
    if not request.message or not request.message.strip():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Message cannot be empty.")

    return await execute_inbound_message(
        {
            "message_id": f"sim-{uuid.uuid4().hex[:12]}",
            "session_id": request.session_id or "simulator",
            "tenant_id": current_user["tenant_id"],
            "from": request.from_number,
            "body": request.message.strip(),
            "type": "chat",
            "test_mode": True,
        },
        skip_openwa=not request.send_via_openwa,
    )


@router.post("/send-expiry-reminders")
async def trigger_expiry_reminders(
    min_age_hours: float = 20.0,
    max_age_hours: float = 23.5,
    dry_run: bool = False,
    current_user: Dict = Depends(get_current_user),
) -> Dict[str, Any]:
    """Send end-of-day 'Do you need anything more? Thank you!' reminders to expiring conversations."""
    from src.services.queue_service import send_expiring_conversation_reminders

    return await send_expiring_conversation_reminders(
        min_age_hours=min_age_hours,
        max_age_hours=max_age_hours,
        dry_run=dry_run,
        tenant_id=current_user.get("tenant_id"),
    )


@router.get("/catalog/products")
async def search_sample_catalog(
    q: str = "",
    category: str = "",
    brand: str = "",
) -> Dict[str, Any]:
    """Sample Product Catalog API (availability, prices, category, brand) for Agent API nodes."""
    ql = q.strip().lower()
    cat = category.strip().lower()
    br = brand.strip().lower()
    matches = []
    for item in SAMPLE_CATALOG:
        if cat and cat not in item["category"].lower():
            continue
        if br and br not in item["brand"].lower():
            continue
        if ql:
            hay = f"{item['name']} {item['brand']} {item['category']} {item['sku']}".lower()
            tokens = [t for t in ql.split() if len(t) >= 2]
            if not any(t in hay for t in tokens):
                continue
        matches.append(item)
    return {"count": len(matches), "products": matches or SAMPLE_CATALOG[:3]}


@router.get("/templates")
async def list_whatsapp_templates(
    current_user: Dict = Depends(get_current_user),
) -> Dict[str, Any]:
    """List reusable local messages for OpenWA workflows."""
    by_name = {t["name"]: t for t in BUILTIN_TEMPLATES}
    by_name.update(CUSTOM_TEMPLATES)
    return {"source": "openwa", "templates": list(by_name.values())}


@router.post("/templates", status_code=status.HTTP_201_CREATED)
async def create_whatsapp_template(
    request: CreateTemplateRequest,
    current_user: Dict = Depends(get_current_user),
) -> Dict[str, Any]:
    """Save a reusable local OpenWA message."""

    if not request.body_text.strip():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Template body_text is required.")

    tpl_name = _normalize_template_name(request.name)
    components: List[Dict[str, Any]] = []
    if request.header_text.strip():
        components.append({"type": "HEADER", "format": "TEXT", "text": request.header_text.strip()})
    components.append({"type": "BODY", "text": request.body_text.strip()})
    if request.footer_text.strip():
        components.append({"type": "FOOTER", "text": request.footer_text.strip()})

    template_obj = {
        "name": tpl_name,
        "language": request.language,
        "category": request.category.upper(),
        "status": "OPENWA_READY",
        "components": components,
    }
    CUSTOM_TEMPLATES[tpl_name] = template_obj
    return {"template": template_obj, "meta_submitted": False, "note": "Saved to the OpenWA message library."}


@router.post("/templates/auto-from-usecase", status_code=status.HTTP_201_CREATED)
async def auto_create_templates_from_usecase(
    current_user: Dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Dict[str, Any]:
    """Auto-create local OpenWA messages tailored to this workspace's use case."""

    tenant_id = UUID(current_user["tenant_id"])
    tenant = await db.get(Tenant, tenant_id)
    ctx = dict(tenant.context or {}) if tenant else {}
    biz_name = (tenant.name if tenant else "IntraFlow") or "IntraFlow"
    use_case = str(ctx.get("use_case") or ctx.get("business_description") or "Customer support, orders, and product catalog")
    prefix = _normalize_template_name(biz_name)[:16]

    specs = [
        {
            "name": f"{prefix}_welcome_menu",
            "category": "UTILITY",
            "header": f"Welcome to {biz_name}",
            "body": f"Hi {{{{1}}}}, welcome to {biz_name}! How can we help with {use_case[:60]} today?",
            "footer": "Reply with an option or your question.",
        },
        {
            "name": f"{prefix}_order_update",
            "category": "UTILITY",
            "header": "Order Status Update",
            "body": "Hi {{1}}, your order {{2}} is currently {{3}}. Reply anytime if you need help.",
            "footer": biz_name,
        },
        {
            "name": f"{prefix}_catalog_quote",
            "category": "MARKETING",
            "header": "Product & Stock Details",
            "body": "Hi {{1}}, {{2}} is available at {{3}}. Reply RESERVE to hold your item.",
            "footer": f"Powered by {biz_name}",
        },
        {
            "name": f"{prefix}_support_handoff",
            "category": "UTILITY",
            "header": "Support Ticket Opened",
            "body": "Hi {{1}}, our specialist has received your request ({{2}}) and will reply shortly.",
            "footer": biz_name,
        },
    ]

    created: List[Dict[str, Any]] = []
    for spec in specs:
        components: List[Dict[str, Any]] = [
            {"type": "HEADER", "format": "TEXT", "text": spec["header"]},
            {"type": "BODY", "text": spec["body"]},
            {"type": "FOOTER", "text": spec["footer"]},
        ]
        obj = {
            "name": spec["name"],
            "language": "en_US",
            "category": spec["category"],
            "status": "OPENWA_READY",
            "components": components,
        }
        CUSTOM_TEMPLATES[spec["name"]] = obj
        created.append(obj)

    return {
        "count": len(created),
        "meta_submitted": 0,
        "use_case": use_case,
        "templates": created,
    }


@router.get("/datasource-questions")
async def get_datasource_questions(
    current_user: Dict = Depends(get_current_user),
) -> Dict[str, Any]:
    """Return the structured questions an AI agent asks before creating an API-backed flow & template."""
    return {"questions": DATASOURCE_QUESTIONS}


@router.post("/agent-setup", status_code=status.HTTP_201_CREATED)
async def create_agent_template_and_flow(
    request: AgentSetupRequest,
    current_user: Dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Dict[str, Any]:
    """Create a Meta template + API-connected agent workflow in one step."""
    from src.database.models import WorkflowStatus
    from src.services.workflow_service import WorkflowService

    if not request.workflow_name.strip() or not request.api_url.strip():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="workflow_name and api_url are required.",
        )

    tpl_name = _normalize_template_name(request.template_name or request.workflow_name)
    tpl_body = request.template_body.strip() or (
        f"Hi {{{{1}}}}, here are the latest details ({request.fields}): {{{{2}}}}."
    )
    tpl_res = await create_whatsapp_template(
        CreateTemplateRequest(
            name=tpl_name,
            category="UTILITY",
            language="en_US",
            header_text=request.template_header,
            body_text=tpl_body,
            footer_text=request.template_footer,
        ),
        current_user=current_user,
    )

    definition = {
        "nodes": [
            {"id": "n1", "type": "trigger", "data": {"label": "Incoming WhatsApp"}},
            {
                "id": "n2",
                "type": "agent",
                "data": {
                    "label": f"{request.workflow_name.strip()} Agent",
                    "message": f"Fetch live data ({request.fields}) from the API and reply clearly.",
                    "api_url": request.api_url.strip(),
                    "api_key": request.api_key.strip(),
                    "template_name": tpl_name,
                },
            },
        ],
        "edges": [{"source": "n1", "target": "n2"}],
        "variables": {},
    }

    svc = WorkflowService()
    workflow = await svc.create_workflow(
        session=db,
        tenant_id=UUID(current_user["tenant_id"]),
        name=request.workflow_name.strip(),
        description=request.description.strip() or f"API-backed agent fetching {request.fields}",
        definition=definition,
        created_by=UUID(current_user["user_id"]),
    )
    if request.activate:
        workflow = await svc.update_workflow(
            session=db,
            workflow_id=workflow.id,
            tenant_id=UUID(current_user["tenant_id"]),
            status=WorkflowStatus.ACTIVE,
        )

    return {
        "template": tpl_res["template"],
        "meta_submitted": tpl_res["meta_submitted"],
        "template_note": tpl_res["note"],
        "workflow": {
            "id": str(workflow.id),
            "name": workflow.name,
            "status": workflow.status.value,
            "definition": workflow.definition,
        },
    }


@router.post("/templates/send")
async def send_whatsapp_template(
    request: SendTemplateRequest,
    current_user: Dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Dict[str, Any]:
    """Send a Meta WhatsApp template message and record it in the conversation."""
    from src.database.models import Conversation, Message, Tenant, User
    from src.services.meta_whatsapp_client import MetaWhatsAppClient

    tenant_id = UUID(current_user["tenant_id"])
    tenant = await db.get(Tenant, tenant_id)
    meta_client = MetaWhatsAppClient.from_business(tenant.context if tenant else None)
    conversation = None
    recipient = (request.to or "").strip()
    phone_number_id = meta_client.phone_number_id or None

    if request.conversation_id:
        conversation = await db.get(Conversation, UUID(request.conversation_id))
        if conversation is None or conversation.tenant_id != tenant_id:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found")
        contact = await db.get(User, conversation.user_id)
        if contact:
            recipient = (contact.whatsapp_id or contact.phone_number or "").split("#")[0]
        if conversation.session_id and conversation.session_id.isdigit():
            phone_number_id = conversation.session_id

    if not recipient:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Recipient phone number is required.")

    delivered = False
    delivery_error = None
    try:
        await meta_client.send_template_message(
            to=recipient,
            template_name=request.template_name,
            language_code=request.language_code,
            body_params=request.body_params or None,
            phone_number_id=phone_number_id,
        )
        delivered = True
    except Exception as exc:
        delivery_error = str(exc)
        logger.warning("Meta template send failed: %s", exc)

    rendered = (
        (request.preview_text.strip() or f"[Template: {request.template_name}]")
        if app_settings.STORE_WHATSAPP_CHATS
        else f"[Template receipt: {request.template_name}]"
    )
    saved_message = None
    if conversation is not None:
        msg = Message(
            tenant_id=tenant_id,
            conversation_id=conversation.id,
            message_id=f"tpl-{uuid.uuid4()}",
            direction="outbound",
            content=rendered,
            message_type="template",
            extra_metadata=(
                {"template_name": request.template_name, "body_params": request.body_params}
                if app_settings.STORE_WHATSAPP_CHATS
                else {"template_name": request.template_name, "receipt_only": True}
            ),
        )
        conversation.message_count = (conversation.message_count or 0) + 1
        db.add(msg)
        await db.commit()
        await db.refresh(msg)
        saved_message = {
            "id": str(msg.id),
            "direction": msg.direction,
            "content": msg.content,
            "created_at": msg.created_at.isoformat() if msg.created_at else "",
        }

    return {
        "delivered": delivered,
        "delivery_error": delivery_error,
        "message": saved_message,
    }


class CreateWaFlowRequest(BaseModel):
    name: str
    categories: List[str] = ["OTHER"]
    flow_json: Optional[Dict[str, Any]] = None


class SendWaFlowRequest(BaseModel):
    to: str
    flow_id: str
    body_text: str
    header_text: str = "Quick Form"
    cta_text: str = "Open"
    screen: str = "WELCOME"


@router.get("/meta-openapi/search")
async def meta_openapi_search(
    q: str = "",
    limit: int = 12,
    current_user: Dict = Depends(get_current_user),
) -> Dict[str, Any]:
    """Search Meta's official Business Messaging OpenAPI v23.0 specification."""
    from src.services.meta_openapi_service import search_meta_openapi

    results = search_meta_openapi(q, limit=limit)
    return {"query": q, "count": len(results), "endpoints": results}


@router.get("/flows")
async def list_wa_flows(
    current_user: Dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Dict[str, Any]:
    """List Meta WhatsApp Flows registered on the configured WABA."""
    from src.services.meta_whatsapp_client import MetaWhatsAppClient

    tenant = await db.get(Tenant, UUID(current_user["tenant_id"]))
    meta_client = MetaWhatsAppClient.from_business(tenant.context if tenant else None)
    try:
        flows = await meta_client.list_flows()
        return {"source": "meta", "flows": flows}
    except Exception as exc:
        return {"source": "fallback", "flows": [], "note": str(exc)}


@router.post("/flows", status_code=status.HTTP_201_CREATED)
async def create_wa_flow(
    request: CreateWaFlowRequest,
    current_user: Dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Dict[str, Any]:
    """Create a Meta WhatsApp Flow (and optionally upload its flow.json)."""
    from src.services.meta_whatsapp_client import MetaWhatsAppClient

    tenant = await db.get(Tenant, UUID(current_user["tenant_id"]))
    meta_client = MetaWhatsAppClient.from_business(tenant.context if tenant else None)
    try:
        created = await meta_client.create_flow(
            name=request.name,
            categories=request.categories,
            flow_json=request.flow_json,
        )
        return {"created": True, "flow": created}
    except Exception as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))


@router.post("/flows/send")
async def send_wa_flow(
    request: SendWaFlowRequest,
    current_user: Dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Dict[str, Any]:
    """Send an interactive Meta WhatsApp Flow to a customer."""
    from src.services.meta_whatsapp_client import MetaWhatsAppClient

    tenant = await db.get(Tenant, UUID(current_user["tenant_id"]))
    meta_client = MetaWhatsAppClient.from_business(tenant.context if tenant else None)
    try:
        res = await meta_client.send_flow_message(
            to=request.to,
            flow_id=request.flow_id,
            body_text=request.body_text,
            header_text=request.header_text,
            cta_text=request.cta_text,
            screen=request.screen,
        )
        return {"delivered": True, "response": res}
    except Exception as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))


def _resolve_dispatch_image_filename(
    raw_filename: str,
    customer_id: str = "",
    fallback_phone: str = "",
    target: str = "",
) -> str:
    """Build an image filename that includes the customer/target ID when not already present."""
    import re
    from pathlib import Path

    base_name = Path((raw_filename or "").strip() or "credit-invoice.png").name or "credit-invoice.png"
    raw_cid = (customer_id or "").strip() or (fallback_phone or "").strip()
    if not raw_cid and target:
        raw_cid = re.sub(r"@.*$", "", target.strip())
    safe_cid = re.sub(r"[^a-zA-Z0-9_-]", "", raw_cid)[:32]
    if safe_cid and safe_cid.lower() not in base_name.lower():
        stem, dot, ext = base_name.rpartition(".")
        if dot and stem:
            return f"{stem}-{safe_cid}.{ext}"
        return f"{base_name}-{safe_cid}.png"
    return base_name


class GroupDispatchRequest(BaseModel):
    event_type: str = "group_broadcast"
    group_name: str = ""
    group_jid: str = ""
    group_link: str = ""
    tag: str = "general"
    customer_id: str = ""
    fallback_phone: str = ""
    message: str
    image_base64: Optional[str] = None
    image_filename: str = ""
    dry_run: bool = False
    bypass_rate_cap: bool = False


class GroupInviteCheckRequest(BaseModel):
    group_link: str = ""
    group_name: str = ""


@router.post("/groups/check-invite")
async def check_group_invite_membership(
    request: GroupInviteCheckRequest,
    current_user: Dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Check if the workspace's WhatsApp session is already in the group and extract its @g.us JID."""
    tenant_id = UUID(current_user["tenant_id"])
    tenant = await db.get(Tenant, tenant_id)
    t_ctx = dict((tenant.context if tenant else None) or {})
    openwa_session_id = str(t_ctx.get("openwa_session_id") or "").strip()
    if not openwa_session_id:
        return {
            "is_member": False,
            "group_jid": "",
            "group_name": "",
            "message": "No active WhatsApp session connected in IntraFlow. Please scan QR first.",
        }

    from src.services.openwa_client import OpenWAClient

    client = OpenWAClient()
    matched = await client.resolve_joined_group_by_invite(
        openwa_session_id,
        invite_link=request.group_link,
        group_name=request.group_name,
    )
    if matched and matched.get("id"):
        return {
            "is_member": True,
            "group_jid": matched["id"],
            "group_name": matched.get("name") or request.group_name,
            "matched_by": matched.get("matched_by") or "invite_code",
            "message": "WhatsApp number is in the group and Group ID was extracted.",
        }
    if matched and matched.get("error") == "session_not_started":
        return {
            "is_member": False,
            "group_jid": "",
            "group_name": request.group_name,
            "message": "WhatsApp session is disconnected / not started in OpenWA. Please start or reconnect the session.",
        }
    return {
        "is_member": False,
        "group_jid": "",
        "group_name": request.group_name,
        "message": "Our WhatsApp number is not added to this group yet. Please add our WhatsApp number to the group first.",
    }


@router.post("/groups/dispatch")
async def dispatch_whatsapp_group_event(
    request: GroupDispatchRequest,
    current_user: Dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Dict[str, Any]:
    """
    Dispatch a text message or PNG image (e.g. attendance check-in, 10 AM stock update,
    payment reminder, or rendered Credit Invoice PNG) to a WhatsApp Business Group or fallback phone.
    """
    import base64
    import re
    import uuid
    from src.agents.parent_agent import _local_outbound_block
    from src.config.settings import settings
    from src.database.models import Conversation, ConversationStatus, Message, Tenant, User
    from src.services.meta_whatsapp_client import MetaWhatsAppClient

    safety_err = _local_outbound_block(request.message, request.image_filename if request.image_base64 else "")
    if safety_err:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=safety_err)

    image_bytes: Optional[bytes] = None
    if request.image_base64:
        try:
            image_bytes = base64.b64decode(request.image_base64)
        except Exception as exc:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid base64 image payload.") from exc
        if len(image_bytes) > 5_000_000:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Image exceeds 5 MB limit.")

    tenant_id = UUID(current_user["tenant_id"])
    tenant = await db.get(Tenant, tenant_id)
    t_ctx = dict((tenant.context if tenant else None) or {})
    allowed_auto_events = [str(e).strip().lower() for e in (t_ctx.get("allowed_auto_events") or []) if str(e).strip()]
    ev_norm = (request.event_type or "").strip().lower()
    if allowed_auto_events and ev_norm not in allowed_auto_events:
        return {
            "status": "blocked_by_policy",
            "event_type": request.event_type,
            "allowed_auto_events": allowed_auto_events,
            "target": request.group_jid or request.fallback_phone or request.group_name,
            "has_image": bool(image_bytes),
            "detail": f"Workspace automation policy currently allows only: {', '.join(allowed_auto_events)}.",
        }
    meta_client = MetaWhatsAppClient.from_business(t_ctx)

    raw_jid = (request.group_jid or "").strip()
    raw_phone = re.sub(r"\D", "", request.fallback_phone or "")
    if len(raw_phone) == 10 and raw_phone[0] in "6789":
        raw_phone = f"91{raw_phone}"

    # Match saved workspace group automation (for member-phone fallback when Meta group is local/pending)
    saved_groups = list(t_ctx.get("group_automations") or [])
    matched_saved: Optional[Dict[str, Any]] = None
    for sg in saved_groups:
        sg_id = str(sg.get("id") or "").strip()
        sg_gid = str(sg.get("group_id") or "").strip()
        sg_link = str(sg.get("invite_link") or "").strip()
        sg_name = str(sg.get("group_name") or "").strip().lower()
        if (
            (raw_jid and raw_jid in {sg_id, sg_gid})
            or (request.group_link and sg_link and request.group_link.strip() == sg_link)
            or (request.group_name and sg_name and request.group_name.strip().lower() == sg_name)
        ):
            matched_saved = sg
            if not raw_jid and sg_gid:
                raw_jid = sg_gid
            break

    extra_att_phones = (
        list(t_ctx.get("attendance_notify_phones") or [])
        if ("attendance" in ev_norm or "attendance" in (request.tag or "").lower())
        else []
    )
    member_phones: List[str] = []
    for p in ([*(matched_saved.get("phones") or [])] if matched_saved else []) + extra_att_phones + ([raw_phone] if raw_phone else []):
        digits = re.sub(r"\D", "", str(p or ""))
        if len(digits) == 10 and digits[0] in "6789":
            digits = f"91{digits}"
        if 10 <= len(digits) <= 15 and digits not in member_phones:
            member_phones.append(digits)

    is_local_placeholder = raw_jid.startswith("local-group-")
    target = ("" if is_local_placeholder else raw_jid) or (member_phones[0] if member_phones else "")
    is_group_target = bool(raw_jid and not is_local_placeholder and (raw_jid.endswith("@g.us") or not raw_jid.isdigit()))
    resolved_image_filename = (
        _resolve_dispatch_image_filename(
            request.image_filename,
            customer_id=request.customer_id or str((matched_saved or {}).get("customer_id") or ""),
            fallback_phone=member_phones[0] if member_phones else raw_phone,
            target=target,
        )
        if image_bytes
        else ""
    )
    delivery_status = "dry_run" if request.dry_run else "queued_intraflow"
    provider_resp: Dict[str, Any] = {}
    msg_db_id = uuid.uuid4()

    async def _send_to_member_phones(phones_list: List[str]) -> Dict[str, Any]:
        sent_to: List[str] = []
        errors: List[str] = []
        uploaded_media_id: Optional[str] = None
        if image_bytes:
            uploaded_media_id = await meta_client.upload_media(
                payload=image_bytes,
                filename=resolved_image_filename,
                content_type="image/png",
            )
        for ph in phones_list:
            try:
                if uploaded_media_id:
                    await meta_client.send_media_message(
                        to=ph,
                        media_id=uploaded_media_id,
                        media_type="image",
                        filename=resolved_image_filename,
                        caption=request.message,
                        recipient_type="individual",
                    )
                else:
                    await meta_client.send_text_message(
                        to=ph,
                        text=request.message,
                        recipient_type="individual",
                    )
                sent_to.append(ph)
            except Exception as p_exc:
                errors.append(f"{ph}: {str(p_exc)[:120]}")
        return {"sent_to": sent_to, "errors": errors}

    openwa_session_id = str(t_ctx.get("openwa_session_id") or "").strip()
    prefer_openwa = str(t_ctx.get("whatsapp_provider") or "").lower() == "openwa" or bool(openwa_session_id)

    # Server-side duplicate guard: prevent multiple rapid retries from sending the same bill/message twice.
    if not request.dry_run:
        import hashlib
        from src.services.queue_service import get_redis

        msg_hash = hashlib.md5((request.message or "").encode("utf-8")).hexdigest()[:16]
        if image_bytes:
            img_hash = hashlib.md5(image_bytes).hexdigest()[:16]
            dedupe_subject = f"{resolved_image_filename}:{img_hash}:{msg_hash}"
        else:
            dedupe_subject = f"text:{msg_hash}"
        dedupe_target = (target or request.group_name or request.group_link or "group").strip().lower()
        dedupe_key = f"openwa:dispatch_dedupe:{tenant_id}:{dedupe_target}:{dedupe_subject}"
        try:
            redis_client = await get_redis()
            if not await redis_client.set(dedupe_key, "1", ex=180, nx=True):
                logger.info("Duplicate dispatch blocked for %s (%s)", dedupe_target, dedupe_subject)
                return {
                    "status": "duplicate_blocked",
                    "event_type": request.event_type,
                    "target": target or request.group_link or request.group_name,
                    "has_image": bool(image_bytes),
                    "provider_response": {"skipped": True, "reason": "duplicate_blocked_within_180s"},
                }
        except Exception as dedupe_exc:
            logger.warning("Dispatch dedupe Redis check failed (continuing): %s", dedupe_exc)

    if not request.dry_run and prefer_openwa and openwa_session_id:
        import re as _re
        from src.services.openwa_client import OpenWAClient
        from src.services.queue_service import queue_openwa_outbound

        queued_targets: List[str] = []
        queue_errors: List[str] = []
        resolved_group_target = target if is_group_target else ""
        inv_link = str((matched_saved or {}).get("invite_link") or request.group_link or "").strip()

        session_not_started = False
        if not resolved_group_target and (inv_link or request.group_name):
            matched_joined = await OpenWAClient().resolve_joined_group_by_invite(
                openwa_session_id,
                invite_link=inv_link,
                group_name=request.group_name,
            )
            if matched_joined and matched_joined.get("id"):
                resolved_group_target = str(matched_joined["id"])
            elif matched_joined and matched_joined.get("error") == "session_not_started":
                session_not_started = True

        if resolved_group_target:
            group_read_only = False
            if resolved_group_target.endswith("@g.us"):
                g_info = await OpenWAClient().get_group_info(openwa_session_id, resolved_group_target)
                if g_info and g_info.get("isReadOnly") is True:
                    group_read_only = True
            if group_read_only:
                queue_errors.append("group: admin-only group and our WhatsApp number is not an admin")
            else:
                ok = await queue_openwa_outbound({
                    "session_id": openwa_session_id,
                    "to": resolved_group_target,
                    "invite_link": "",
                    "text": request.message,
                    "image_base64": request.image_base64 or "",
                    "image_filename": resolved_image_filename,
                    "event_type": request.event_type,
                    "bypass_rate_cap": bool(request.bypass_rate_cap),
                    "message_db_id": str(msg_db_id),
                })
                if ok:
                    queued_targets.append(resolved_group_target)
                else:
                    queue_errors.append("group: Redis queue unavailable")
        elif session_not_started:
            queue_errors.append("group: WhatsApp session is disconnected / not started")
        elif inv_link and "chat.whatsapp.com" in inv_link:
            queue_errors.append("group: session not in group (auto-join disabled)")
        else:
            import random
            shuffled_phones = list(member_phones)
            random.shuffle(shuffled_phones)
            for ph in shuffled_phones:
                ok = await queue_openwa_outbound({
                    "session_id": openwa_session_id,
                    "to": ph,
                    "text": request.message,
                    "image_base64": request.image_base64 or "",
                    "image_filename": resolved_image_filename,
                    "event_type": request.event_type,
                    "bypass_rate_cap": bool(request.bypass_rate_cap),
                    "message_db_id": str(msg_db_id),
                })
                if ok:
                    queued_targets.append(ph)
                else:
                    queue_errors.append(f"{ph}: Redis queue unavailable")

        if queued_targets:
            delivery_status = "queued"
            target = ",".join(queued_targets)
            provider_resp = {"provider": "openwa", "queued_to": queued_targets, "errors": queue_errors}
        else:
            provider_resp = {"queued": False, "provider": "openwa", "openwa_note": "; ".join(queue_errors)[:260] or "No OpenWA targets"}
    elif not request.dry_run and meta_client.access_token and meta_client.phone_number_id:
        if is_group_target and target:
            try:
                if image_bytes:
                    media_id = await meta_client.upload_media(
                        payload=image_bytes,
                        filename=resolved_image_filename,
                        content_type="image/png",
                    )
                    provider_resp = await meta_client.send_media_message(
                        to=target,
                        media_id=media_id,
                        media_type="image",
                        filename=resolved_image_filename,
                        caption=request.message,
                        recipient_type="group",
                    )
                else:
                    provider_resp = await meta_client.send_text_message(
                        to=target,
                        text=request.message,
                        recipient_type="group",
                    )
                delivery_status = "sent"
            except Exception as send_exc:
                if member_phones:
                    fb = await _send_to_member_phones(member_phones)
                    if fb["sent_to"]:
                        delivery_status = "sent"
                        target = ",".join(fb["sent_to"])
                        provider_resp = {"mode": "member_fallback", **fb}
                    else:
                        provider_resp = {"queued": True, "meta_note": "; ".join(fb["errors"])[:260]}
                else:
                    provider_resp = {"queued": True, "meta_note": str(send_exc)[:260]}
        elif member_phones:
            fb = await _send_to_member_phones(member_phones)
            if fb["sent_to"]:
                delivery_status = "sent"
                target = ",".join(fb["sent_to"])
                provider_resp = {"mode": "member_broadcast", **fb}
            else:
                provider_resp = {"queued": True, "meta_note": "; ".join(fb["errors"])[:260]}

    wa_key = f"grp:{raw_jid or request.group_name or raw_phone or 'broadcast'}"[:90]
    scoped_wa = f"{wa_key}#{str(tenant_id)[:8]}"
    contact = (
        await db.execute(select(User).where(User.tenant_id == tenant_id, User.whatsapp_id == scoped_wa))
    ).scalar_one_or_none()
    if contact is None:
        contact = User(
            tenant_id=tenant_id,
            whatsapp_id=scoped_wa,
            phone_number=(raw_phone or raw_jid or "group")[:20],
            name=(request.group_name or f"WABA Group ({request.tag})")[:200],
        )
        db.add(contact)
        await db.flush()

    conv = (
        await db.execute(
            select(Conversation)
            .where(
                Conversation.tenant_id == tenant_id,
                Conversation.user_id == contact.id,
                Conversation.session_id == "waba-group-dispatch",
            )
            .order_by(Conversation.started_at.desc())
        )
    ).scalars().first()
    if conv is None:
        conv = Conversation(
            tenant_id=tenant_id,
            user_id=contact.id,
            session_id="waba-group-dispatch",
            status=ConversationStatus.ACTIVE,
            message_count=0,
            extra_metadata={
                "workflow": f"WABA Group Automation ({request.event_type})",
                "source": "waba_group_dispatch",
                "group_name": request.group_name,
                "group_link": request.group_link,
                "group_jid": request.group_jid,
                "tags": [request.tag, request.event_type],
            },
        )
        db.add(conv)
        await db.flush()

    attachment_meta = None
    msg_type = "text"
    if image_bytes:
        from src.agents.parent_agent import _image_kind
        from src.api.conversation_routes import UPLOADS

        fname = resolved_image_filename or "credit-invoice.png"
        detected = _image_kind(image_bytes)
        if detected:
            kind = "image"
            ctype = detected
            msg_type = "image"
        elif fname.lower().endswith(".pdf") or image_bytes[:4] == b"%PDF":
            kind = "file"
            ctype = "application/pdf"
            msg_type = "document"
        else:
            kind = "file"
            ctype = "application/octet-stream"
            msg_type = "document"

        if app_settings.STORE_MEDIA_ON_DISK:
            file_id = str(uuid.uuid4())
            folder = UPLOADS / str(tenant_id)
            folder.mkdir(parents=True, exist_ok=True)
            (folder / file_id).write_bytes(image_bytes)
            attachment_meta = {
                "file_id": file_id,
                "filename": fname,
                "content_type": ctype,
                "kind": kind,
                "size": len(image_bytes),
            }
        else:
            attachment_meta = {
                "filename": fname,
                "content_type": ctype,
                "kind": kind,
                "size": len(image_bytes),
            }

    db.add(
        Message(
            id=msg_db_id,
            tenant_id=tenant_id,
            conversation_id=conv.id,
            message_id=f"grp-{uuid.uuid4()}",
            direction="outbound",
            content=request.message if app_settings.STORE_WHATSAPP_CHATS else "",
            message_type=msg_type,
            extra_metadata={
                "event_type": request.event_type,
                "tag": request.tag,
                "group_name": request.group_name,
                "group_link": request.group_link,
                "has_image": bool(image_bytes),
                "image_bytes": len(image_bytes) if image_bytes else 0,
                **({"attachment": attachment_meta} if attachment_meta else {}),
                "status": delivery_status,
                "openwa_note": str(provider_resp.get("openwa_note") or ""),
                "error": "; ".join(str(e) for e in (provider_resp.get("errors") or [])),
                **({"receipt_only": True} if not app_settings.STORE_WHATSAPP_CHATS else {}),
            },
        )
    )
    conv.message_count = (conv.message_count or 0) + 1
    await db.commit()

    return {
        "status": delivery_status,
        "event_type": request.event_type,
        "target": target or request.group_link or request.group_name,
        "has_image": bool(image_bytes),
        "conversation_id": str(conv.id),
        "provider_response": provider_resp,
    }


class WorkspaceGroupCreateRequest(BaseModel):
    group_name: str
    description: str = ""
    join_approval_mode: str = "auto_approve"
    invite_link: str = ""
    phones: List[str] = []
    events: List[str] = ["attendance_checkin", "attendance_checkout"]
    send_invites: bool = False


class WorkspaceGroupUpdateRequest(BaseModel):
    group_name: Optional[str] = None
    description: Optional[str] = None
    invite_link: Optional[str] = None
    phones: Optional[List[str]] = None
    events: Optional[List[str]] = None
    enabled: Optional[bool] = None


class WorkspaceGroupShareRequest(BaseModel):
    phones: Optional[List[str]] = None
    custom_message: str = ""


def _normalize_group_phones(raw_phones: List[str]) -> List[str]:
    import re

    out: List[str] = []
    for raw in raw_phones or []:
        for chunk in re.split(r"[,\s;]+", str(raw or "")):
            digits = re.sub(r"\D", "", chunk)
            if len(digits) == 10 and digits[0] in "6789":
                digits = f"91{digits}"
            if 10 <= len(digits) <= 15 and digits not in out:
                out.append(digits)
    return out


def _serialize_workspace_group(entry: Dict[str, Any], workspace_name: str = "") -> Dict[str, Any]:
    from urllib.parse import quote

    gid = str(entry.get("group_id") or "").strip()
    is_meta_live = bool(gid and not gid.startswith("local-group-"))
    gname = str(entry.get("group_name") or "WhatsApp Group").strip()
    link = str(entry.get("invite_link") or "").strip()
    events = [str(e).strip().lower() for e in (entry.get("events") or []) if str(e).strip()]
    if not events:
        legacy_ev = str(entry.get("event") or "").strip()
        if legacy_ev == "attendance_checkin_checkout":
            events = ["attendance_checkin", "attendance_checkout"]
        elif legacy_ev:
            events = [legacy_ev]
    share_text = (
        f"Join *{gname}*"
        + (f" ({workspace_name})" if workspace_name else "")
        + (f" on WhatsApp: {link}" if link else "")
    )
    return {
        "id": str(entry.get("id") or gid or uuid.uuid4().hex[:8]),
        "group_id": gid,
        "group_name": gname,
        "description": str(entry.get("description") or ""),
        "invite_link": link,
        "qr_image_url": str(entry.get("qr_image_url") or ""),
        "link_type": "meta_group" if (is_meta_live and "chat.whatsapp.com" in link) else ("wa_optin" if link else "none"),
        "whatsapp_share_url": f"https://wa.me/?text={quote(share_text)}" if link else "",
        "phones": _normalize_group_phones(list(entry.get("phones") or [])),
        "events": events,
        "enabled": bool(entry.get("enabled", True)),
        "is_meta_live": is_meta_live,
        "meta_note": str(entry.get("meta_note") or ""),
        "created_at": str(entry.get("created_at") or ""),
    }


def _extract_meta_error_detail(exc: Exception) -> str:
    import httpx

    if isinstance(exc, httpx.HTTPStatusError) and exc.response is not None:
        try:
            err = (exc.response.json() or {}).get("error") or {}
            code = err.get("code")
            msg = err.get("message") or exc.response.text[:240]
            if code == 131215 or "131215" in str(msg):
                return (
                    "Meta Groups API (#131215): This phone number has not unlocked Meta's Cloud Groups tier yet "
                    "(requires Official Business Account / Blue Tick or 100K messaging tier). "
                    "Saved in Member Broadcast Mode — updates will deliver to member numbers automatically, "
                    "and you can click 'Sync on Meta' once eligible."
                )
            return f"Meta Graph API ({code or exc.response.status_code}): {msg}"
        except Exception:
            return exc.response.text[:240]
    return str(exc)[:240]


@router.get("/groups")
async def list_workspace_whatsapp_groups(
    current_user: Dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Dict[str, Any]:
    """List workspace WhatsApp groups, invite links, and live Meta Cloud API groups."""
    from src.services.meta_whatsapp_client import MetaWhatsAppClient

    tenant = await db.get(Tenant, UUID(current_user["tenant_id"]))
    if tenant is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workspace not found")

    ctx = dict(tenant.context or {})
    saved = list(ctx.get("group_automations") or [])
    by_gid: Dict[str, Dict[str, Any]] = {}
    ordered: List[Dict[str, Any]] = []
    for item in saved:
        ser = _serialize_workspace_group(item, workspace_name=tenant.name)
        ordered.append(ser)
        if ser["group_id"]:
            by_gid[ser["group_id"]] = ser

    meta_client = MetaWhatsAppClient.from_business(ctx)
    live_groups_count = 0
    if meta_client.access_token and meta_client.phone_number_id:
        try:
            live = await meta_client.list_groups()
            live_groups_count = len(live)
            for lg in live:
                lg_id = str(lg.get("id") or "").strip()
                if not lg_id:
                    continue
                if lg_id in by_gid:
                    if lg.get("invite_link") and not by_gid[lg_id]["invite_link"]:
                        by_gid[lg_id]["invite_link"] = str(lg["invite_link"])
                else:
                    ordered.append(
                        _serialize_workspace_group(
                            {
                                "id": lg_id[:12],
                                "group_id": lg_id,
                                "group_name": str(lg.get("subject") or "Meta WhatsApp Group"),
                                "description": str(lg.get("description") or ""),
                                "invite_link": str(lg.get("invite_link") or ""),
                                "phones": [],
                                "events": ["group_broadcast"],
                                "enabled": True,
                            },
                            workspace_name=tenant.name,
                        )
                    )
        except Exception as exc:
            logger.info("Meta list_groups note: %s", exc)

    return {
        "groups": ordered,
        "live_meta_groups_count": live_groups_count,
        "phone_number_id": meta_client.phone_number_id or "",
        "whatsapp_phone_number": str(ctx.get("whatsapp_phone_number") or ""),
        "allowed_auto_events": list(ctx.get("allowed_auto_events") or []),
    }


@router.post("/groups", status_code=status.HTTP_201_CREATED)
async def create_workspace_whatsapp_group(
    request: WorkspaceGroupCreateRequest,
    current_user: Dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Dict[str, Any]:
    """Create a WhatsApp group via the workspace's Meta number (with invite link + member fallback)."""
    from sqlalchemy.orm.attributes import flag_modified
    from src.services.meta_whatsapp_client import MetaWhatsAppClient

    gname = (request.group_name or "").strip()
    if len(gname) < 2:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Group name must be at least 2 characters.")

    tenant = await db.get(Tenant, UUID(current_user["tenant_id"]))
    if tenant is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workspace not found")

    ctx = dict(tenant.context or {})
    meta_client = MetaWhatsAppClient.from_business(ctx)
    phones = _normalize_group_phones(request.phones)
    events = [str(e).strip().lower() for e in (request.events or []) if str(e).strip()] or [
        "attendance_checkin",
        "attendance_checkout",
    ]
    desc = (request.description or "").strip() or f"Official WhatsApp group for {tenant.name}"

    rule_id = uuid.uuid4().hex[:8]
    group_id = ""
    invite_link = (request.invite_link or "").strip()
    qr_image_url = ""
    meta_note = ""
    if meta_client.access_token and meta_client.phone_number_id:
        try:
            created = await meta_client.create_group(
                subject=gname,
                description=desc,
                join_approval_mode=request.join_approval_mode or "auto_approve",
            )
            group_id = str(created.get("id") or (created.get("data") or {}).get("id") or "").strip()
            meta_link = str(created.get("invite_link") or (created.get("data") or {}).get("invite_link") or "").strip()
            if group_id and not meta_link:
                try:
                    meta_link = await meta_client.get_group_invite_link(group_id)
                except Exception:
                    meta_link = ""
            if meta_link:
                invite_link = meta_link
        except Exception as exc:
            meta_note = _extract_meta_error_detail(exc)
            group_id = f"local-group-{rule_id}"
            if not invite_link:
                try:
                    is_att = any("attendance" in e for e in events)
                    join_cmd = (
                        f"JOIN ATTENDANCE ({rule_id})"
                        if is_att
                        else f"JOIN GROUP {rule_id} - {gname[:60]}"
                    )
                    qrdl = await meta_client.create_qr_deep_link(join_cmd)
                    invite_link = str(qrdl.get("deep_link_url") or "").strip()
                    qr_image_url = str(qrdl.get("qr_image_url") or "").strip()
                except Exception as qr_exc:
                    logger.info("Meta QR deep link fallback: %s", qr_exc)
    else:
        meta_note = "Meta WhatsApp token/phone_number_id not configured; saved in local group mode."
        group_id = f"local-group-{rule_id}"

    if not invite_link:
        import re as _re
        from urllib.parse import quote as _quote

        wa_digits = _re.sub(r"\D", "", str(ctx.get("whatsapp_phone_number") or ""))
        if wa_digits:
            join_txt = f"JOIN GROUP {rule_id} - {gname[:60]}"
            invite_link = f"https://wa.me/{wa_digits}?text={_quote(join_txt)}"

    entry: Dict[str, Any] = {
        "id": rule_id,
        "group_id": group_id,
        "group_name": gname[:128],
        "description": desc[:512],
        "invite_link": invite_link,
        "qr_image_url": qr_image_url,
        "phones": phones,
        "events": events,
        "event": "attendance_checkin_checkout"
        if {"attendance_checkin", "attendance_checkout"}.issubset(set(events))
        else (events[0] if events else "custom"),
        "enabled": True,
        "meta_note": meta_note,
        "created_at": datetime.utcnow().isoformat(),
    }

    saved = list(ctx.get("group_automations") or [])
    saved.insert(0, entry)
    ctx["group_automations"] = saved
    tenant.context = ctx
    flag_modified(tenant, "context")
    await db.commit()
    await db.refresh(tenant)

    invites_sent: List[Dict[str, Any]] = []
    if request.send_invites and invite_link and phones and meta_client.access_token and meta_client.phone_number_id:
        for ph in phones:
            try:
                await meta_client.send_text_message(
                    to=ph,
                    text=f"Hi! Join *{gname}* ({tenant.name}) on WhatsApp: {invite_link}",
                )
                invites_sent.append({"phone": ph, "sent": True})
            except Exception as exc:
                invites_sent.append({"phone": ph, "sent": False, "error": _extract_meta_error_detail(exc)})

    serialized = _serialize_workspace_group(entry, workspace_name=tenant.name)
    return {
        "group": serialized,
        "invites_sent": invites_sent,
        "meta_note": meta_note,
    }


@router.put("/groups/{rule_id}")
async def update_workspace_whatsapp_group(
    rule_id: str,
    request: WorkspaceGroupUpdateRequest,
    current_user: Dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Dict[str, Any]:
    """Update a workspace WhatsApp group's name, invite link, member phones, or event tags."""
    from sqlalchemy.orm.attributes import flag_modified

    tenant = await db.get(Tenant, UUID(current_user["tenant_id"]))
    if tenant is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workspace not found")

    ctx = dict(tenant.context or {})
    saved = list(ctx.get("group_automations") or [])
    target_item: Optional[Dict[str, Any]] = None
    for item in saved:
        if str(item.get("id")) == rule_id or str(item.get("group_id")) == rule_id:
            target_item = item
            break
    if target_item is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Group not found")

    if request.group_name is not None and request.group_name.strip():
        target_item["group_name"] = request.group_name.strip()[:128]
    if request.description is not None:
        target_item["description"] = request.description.strip()[:512]
    if request.invite_link is not None:
        target_item["invite_link"] = request.invite_link.strip()
    if request.phones is not None:
        target_item["phones"] = _normalize_group_phones(request.phones)
    if request.events is not None:
        evs = [str(e).strip().lower() for e in request.events if str(e).strip()]
        target_item["events"] = evs
        target_item["event"] = (
            "attendance_checkin_checkout"
            if {"attendance_checkin", "attendance_checkout"}.issubset(set(evs))
            else (evs[0] if evs else "custom")
        )
    if request.enabled is not None:
        target_item["enabled"] = bool(request.enabled)

    ctx["group_automations"] = saved
    tenant.context = ctx
    flag_modified(tenant, "context")
    await db.commit()
    return {"group": _serialize_workspace_group(target_item, workspace_name=tenant.name)}


@router.post("/groups/{rule_id}/sync-meta")
async def sync_workspace_group_with_meta(
    rule_id: str,
    current_user: Dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Dict[str, Any]:
    """Create the group on Meta Cloud API (if local) or refresh its official chat.whatsapp.com invite link."""
    from sqlalchemy.orm.attributes import flag_modified
    from src.services.meta_whatsapp_client import MetaWhatsAppClient

    tenant = await db.get(Tenant, UUID(current_user["tenant_id"]))
    if tenant is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workspace not found")

    ctx = dict(tenant.context or {})
    saved = list(ctx.get("group_automations") or [])
    target_item: Optional[Dict[str, Any]] = None
    for item in saved:
        if str(item.get("id")) == rule_id or str(item.get("group_id")) == rule_id:
            target_item = item
            break
    if target_item is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Group not found")

    meta_client = MetaWhatsAppClient.from_business(ctx)
    gid = str(target_item.get("group_id") or "").strip()
    synced = False
    meta_note = ""
    try:
        if not gid or gid.startswith("local-group-"):
            created = await meta_client.create_group(
                subject=str(target_item.get("group_name") or "WhatsApp Group"),
                description=str(target_item.get("description") or f"Official WhatsApp group for {tenant.name}"),
            )
            new_gid = str(created.get("id") or (created.get("data") or {}).get("id") or "").strip()
            link = str(created.get("invite_link") or (created.get("data") or {}).get("invite_link") or "").strip()
            if new_gid:
                target_item["group_id"] = new_gid
                if not link:
                    link = await meta_client.get_group_invite_link(new_gid)
                if link:
                    target_item["invite_link"] = link
                target_item["meta_note"] = ""
                synced = True
        else:
            link = await meta_client.get_group_invite_link(gid)
            if link:
                target_item["invite_link"] = link
            target_item["meta_note"] = ""
            synced = True
    except Exception as exc:
        meta_note = _extract_meta_error_detail(exc)
        target_item["meta_note"] = meta_note

    ctx["group_automations"] = saved
    tenant.context = ctx
    flag_modified(tenant, "context")
    await db.commit()
    return {
        "synced": synced,
        "meta_note": meta_note,
        "group": _serialize_workspace_group(target_item, workspace_name=tenant.name),
    }


@router.post("/groups/{rule_id}/share-link")
async def share_workspace_group_invite_link(
    rule_id: str,
    request: WorkspaceGroupShareRequest,
    current_user: Dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Dict[str, Any]:
    """Send a group's invite link via the workspace's WhatsApp number to member phones."""
    from src.services.meta_whatsapp_client import MetaWhatsAppClient

    tenant = await db.get(Tenant, UUID(current_user["tenant_id"]))
    if tenant is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workspace not found")

    ctx = dict(tenant.context or {})
    saved = list(ctx.get("group_automations") or [])
    target_item = next(
        (i for i in saved if str(i.get("id")) == rule_id or str(i.get("group_id")) == rule_id),
        None,
    )
    if target_item is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Group not found")

    ser = _serialize_workspace_group(target_item, workspace_name=tenant.name)
    if not ser["invite_link"]:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This group does not have an invite link yet. Sync with Meta or paste an invite link first.",
        )

    recipients = _normalize_group_phones(request.phones) if request.phones is not None else ser["phones"]
    if not recipients:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Add at least one recipient phone number to send the invite link.",
        )

    msg = (request.custom_message or "").strip() or (
        f"Hi! Join *{ser['group_name']}* ({tenant.name}) on WhatsApp:\n{ser['invite_link']}"
    )
    meta_client = MetaWhatsAppClient.from_business(ctx)
    results: List[Dict[str, Any]] = []
    for ph in recipients:
        try:
            await meta_client.send_text_message(to=ph, text=msg)
            results.append({"phone": ph, "sent": True})
        except Exception as exc:
            results.append({"phone": ph, "sent": False, "error": _extract_meta_error_detail(exc)})

    return {
        "group": ser,
        "whatsapp_share_url": ser["whatsapp_share_url"],
        "sent_count": sum(1 for r in results if r["sent"]),
        "results": results,
    }


@router.delete("/groups/{rule_id}", status_code=status.HTTP_200_OK)
async def delete_workspace_whatsapp_group(
    rule_id: str,
    delete_on_meta: bool = False,
    current_user: Dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Dict[str, Any]:
    """Remove a WhatsApp group rule from the workspace (and optionally delete on Meta)."""
    from sqlalchemy.orm.attributes import flag_modified
    from src.services.meta_whatsapp_client import MetaWhatsAppClient

    tenant = await db.get(Tenant, UUID(current_user["tenant_id"]))
    if tenant is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workspace not found")

    ctx = dict(tenant.context or {})
    saved = list(ctx.get("group_automations") or [])
    removed = None
    remaining = []
    for item in saved:
        if removed is None and (str(item.get("id")) == rule_id or str(item.get("group_id")) == rule_id):
            removed = item
        else:
            remaining.append(item)
    if removed is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Group not found")

    meta_deleted = False
    gid = str(removed.get("group_id") or "").strip()
    if delete_on_meta and gid and not gid.startswith("local-group-"):
        try:
            await MetaWhatsAppClient.from_business(ctx).delete_group(gid)
            meta_deleted = True
        except Exception as exc:
            logger.warning("Meta delete_group skipped for %s: %s", gid, exc)

    ctx["group_automations"] = remaining
    tenant.context = ctx
    flag_modified(tenant, "context")
    await db.commit()
    return {"deleted": True, "id": rule_id, "meta_deleted": meta_deleted}


class OpenWASendRequest(BaseModel):
    to: str
    message: str = ""
    text: str = ""
    contact_name: str = ""
    file_url: Optional[str] = None
    file_base64: Optional[str] = None
    image_base64: Optional[str] = None
    html_content: Optional[str] = None
    filename: str = ""
    image_filename: str = ""
    mimetype: str = ""
    bypass_rate_cap: bool = True


async def _resolve_tenant_openwa_session(tenant: Tenant, db: AsyncSession) -> str:
    ctx = dict(tenant.context or {})
    sid = str(ctx.get("openwa_session_id") or "").strip()
    if sid:
        return sid
    res = await db.execute(
        select(WhatsAppSession)
        .where(WhatsAppSession.tenant_id == tenant.id)
        .order_by(WhatsAppSession.created_at.desc())
    )
    for row in res.scalars().all():
        if row.session_id and not row.session_id.isdigit():
            return row.session_id
    return ""


@router.post("/openwa/send")
async def send_openwa_direct_message(
    request: OpenWASendRequest,
    current_user: Dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Dict[str, Any]:
    """Start a new WhatsApp chat or send a 1-to-1 / group message via the tenant's OpenWA FIFO queue."""
    import re
    from src.database.models import Conversation, ConversationStatus, Message, User
    from src.services.queue_service import queue_openwa_outbound

    tenant_id = UUID(current_user["tenant_id"])
    tenant = await db.get(Tenant, tenant_id)
    if tenant is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workspace not found")

    session_id = await _resolve_tenant_openwa_session(tenant, db)
    if not session_id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No OpenWA session found. Link WhatsApp QR in Settings first.")

    text = (request.message or request.text or "").strip()
    media_b64 = (request.file_base64 or request.image_base64 or "").strip()
    media_filename = (request.filename or request.image_filename or "").strip()
    media_mime = (request.mimetype or "").strip()
    file_url = (request.file_url or "").strip()
    html_content = (request.html_content or "").strip()
    if not media_b64 and not file_url and html_content:
        import base64 as _base64
        import io as _io
        try:
            from xhtml2pdf import pisa
        except ImportError:
            raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="PDF renderer (xhtml2pdf) is not installed.")
        pdf_buf = _io.BytesIO()
        pisa_status = pisa.CreatePDF(html_content, dest=pdf_buf, encoding="utf-8")
        pdf_bytes = pdf_buf.getvalue()
        if pisa_status.err or not pdf_bytes:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Failed to render html_content to PDF.")
        media_b64 = _base64.b64encode(pdf_bytes).decode("ascii")
        if not media_filename:
            media_filename = "document.pdf"
        elif not media_filename.lower().endswith(".pdf"):
            media_filename = f"{media_filename}.pdf"
        if not media_mime:
            media_mime = "application/pdf"
    if not media_b64 and file_url:
        import base64
        from urllib.parse import urlparse
        import httpx

        if not (file_url.startswith("http://") or file_url.startswith("https://")):
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="file_url must be an http or https URL.")
        try:
            async with httpx.AsyncClient(timeout=45.0, follow_redirects=True) as http_client:
                resp = await http_client.get(file_url)
                resp.raise_for_status()
                raw_bytes = resp.content
        except Exception as exc:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=f"Failed to download file_url: {exc}")
        if len(raw_bytes) > 32 * 1024 * 1024:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="file_url exceeds 32 MB limit.")
        if not raw_bytes:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Downloaded file_url is empty.")
        media_b64 = base64.b64encode(raw_bytes).decode("ascii")
        if not media_mime:
            ct = str(resp.headers.get("content-type") or "").split(";", 1)[0].strip()
            if ct and ct != "application/octet-stream":
                media_mime = ct
        if not media_filename:
            cd = str(resp.headers.get("content-disposition") or "")
            m_fn = re.search(r'filename\*?=(?:UTF-8\'\')?"?([^";\r\n]+)"?', cd, flags=re.I)
            if m_fn:
                media_filename = m_fn.group(1).strip()
            else:
                url_path = urlparse(file_url).path.rstrip("/")
                if "/" in url_path:
                    media_filename = url_path.rsplit("/", 1)[-1]
    raw_to = (request.to or "").strip()
    if not raw_to or (not text and not media_b64):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Recipient and message or file are required.")

    if media_b64 and not media_filename:
        media_filename = "document.pdf" if "pdf" in media_mime.lower() else "attachment.png"

    invite_link_val = ""
    if "chat.whatsapp.com/" in raw_to.lower():
        from src.services.openwa_client import OpenWAClient
        matched = await OpenWAClient().resolve_joined_group_by_invite(session_id, invite_link=raw_to)
        if matched and matched.get("id"):
            clean_to = str(matched["id"])
            phone_display = str(matched.get("subject") or clean_to.split("@")[0])
        else:
            clean_to = ""
            invite_link_val = raw_to
            phone_display = raw_to.rstrip("/").split("/")[-1][:20]
    elif raw_to.endswith("@g.us") or raw_to.endswith("@c.us"):
        clean_to = raw_to
        phone_display = raw_to.split("@")[0]
    else:
        digits = re.sub(r"\D", "", raw_to)
        if len(digits) == 10 and digits[0] in "6789":
            digits = f"91{digits}"
        if len(digits) < 8:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Enter a valid phone number or WhatsApp group link.")
        clean_to = digits
        phone_display = digits

    target_ref = clean_to or invite_link_val
    from src.config.settings import settings as app_settings
    if not app_settings.STORE_WHATSAPP_CHATS:
        queued = await queue_openwa_outbound({
            "session_id": session_id,
            "to": clean_to,
            "invite_link": invite_link_val,
            "text": text,
            "image_base64": media_b64,
            "image_filename": media_filename,
            "mimetype": media_mime,
            "bypass_rate_cap": bool(request.bypass_rate_cap),
            "event_type": "direct_chat",
        })
        return {
            "status": "queued" if queued else "failed",
            "to": target_ref,
            "has_file": bool(media_b64),
            "filename": media_filename if media_b64 else "",
        }

    scoped_wa = f"{target_ref}#{str(tenant_id)[:8]}"
    contact = (
        await db.execute(select(User).where(User.tenant_id == tenant_id, User.whatsapp_id == scoped_wa))
    ).scalar_one_or_none()
    if contact is None:
        contact = (
            await db.execute(select(User).where(User.tenant_id == tenant_id, User.whatsapp_id == target_ref))
        ).scalar_one_or_none()
    if contact is None:
        contact = User(
            tenant_id=tenant_id,
            whatsapp_id=scoped_wa,
            phone_number=phone_display[:20],
            name=(request.contact_name or phone_display)[:200],
        )
        db.add(contact)
        await db.flush()

    conv = (
        await db.execute(
            select(Conversation)
            .where(
                Conversation.tenant_id == tenant_id,
                Conversation.user_id == contact.id,
                Conversation.status == ConversationStatus.ACTIVE,
            )
            .order_by(Conversation.started_at.desc())
        )
    ).scalars().first()
    if conv is None:
        conv = Conversation(
            tenant_id=tenant_id,
            user_id=contact.id,
            session_id=session_id,
            status=ConversationStatus.ACTIVE,
            message_count=0,
            extra_metadata={"source": "openwa_direct", "tags": ["WhatsApp"]},
        )
        db.add(conv)
        await db.flush()

    msg_type = "text"
    msg_meta: Dict[str, Any] = {"status": "queued"}
    if media_b64:
        import mimetypes
        resolved_mime = media_mime or mimetypes.guess_type(media_filename)[0] or "application/octet-stream"
        msg_type = "image" if resolved_mime.startswith("image/") else "document"
        msg_meta["attachment"] = {"filename": media_filename, "content_type": resolved_mime}

    msg = Message(
        tenant_id=tenant_id,
        conversation_id=conv.id,
        message_id=f"ow-{uuid.uuid4()}",
        direction="outbound",
        content=text or f"Sent {media_filename}",
        message_type=msg_type,
        extra_metadata=msg_meta,
    )
    conv.message_count = (conv.message_count or 0) + 1
    db.add(msg)
    await db.commit()
    await db.refresh(conv)
    await db.refresh(msg)

    queued = await queue_openwa_outbound({
        "session_id": session_id,
        "to": clean_to,
        "invite_link": invite_link_val,
        "text": text,
        "image_base64": media_b64,
        "image_filename": media_filename,
        "mimetype": media_mime,
        "bypass_rate_cap": bool(request.bypass_rate_cap),
        "event_type": "direct_chat",
        "message_db_id": str(msg.id),
    })
    if not queued:
        from sqlalchemy.orm.attributes import flag_modified
        meta = dict(msg.extra_metadata or {})
        meta["status"] = "failed"
        meta["error"] = "Redis queue unavailable"
        meta["delivery_error"] = "Redis queue unavailable"
        msg.extra_metadata = meta
        flag_modified(msg, "extra_metadata")
        await db.commit()
    return {
        "status": "queued" if queued else "failed",
        "conversation_id": str(conv.id),
        "message_id": str(msg.id),
        "to": target_ref,
    }


@router.get("/openwa/chats")
async def list_tenant_openwa_chats(
    current_user: Dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Dict[str, Any]:
    """Fetch live chats & groups from the signed-in tenant's OpenWA session."""
    import httpx

    tenant_id = UUID(current_user["tenant_id"])
    tenant = await db.get(Tenant, tenant_id)
    if tenant is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workspace not found")

    session_id = await _resolve_tenant_openwa_session(tenant, db)
    if not session_id:
        return {"session_id": "", "chats": []}

    client = OpenWAClient()
    chats_out: List[Dict[str, Any]] = []
    try:
        async with httpx.AsyncClient(timeout=12.0) as http:
            ref = await client._resolve_session_ref(http, session_id)
            resp = await http.get(f"{client.base_url}/sessions/{ref}/chats", params={"limit": 30}, headers=client.headers)
            if resp.status_code < 400:
                raw = resp.json()
                items = raw.get("data") if isinstance(raw, dict) else (raw if isinstance(raw, list) else [])
                for c in items:
                    if not isinstance(c, dict):
                        continue
                    cid = str(c.get("id") or c.get("chatId") or "")
                    if not cid:
                        continue
                    chats_out.append({
                        "chat_id": cid,
                        "name": str(c.get("name") or c.get("pushName") or cid.split("@")[0]),
                        "phone": cid.split("@")[0],
                        "is_group": cid.endswith("@g.us") or bool(c.get("isGroup")),
                        "unread_count": int(c.get("unreadCount") or 0),
                    })
    except Exception as exc:
        logger.debug("OpenWA live chats fetch skipped for %s: %s", session_id, exc)

    return {"session_id": session_id, "chats": chats_out}

