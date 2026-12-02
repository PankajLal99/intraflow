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


@router.get("/sessions")
async def list_sessions(
    current_user: Dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> List[Dict[str, Any]]:
    """List WhatsApp sessions for the authenticated tenant."""
    tenant_id = UUID(current_user["tenant_id"])
    res = await db.execute(
        select(WhatsAppSession)
        .where(WhatsAppSession.tenant_id == tenant_id)
        .order_by(WhatsAppSession.created_at.desc())
    )
    return [_serialize_session(row) for row in res.scalars().all()]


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
        openwa_note = f"OpenWA gateway not reachable ({exc}). Session saved for webhook & simulator."
        logger.info("OpenWA start_session skipped for %s: %s", session_id, exc)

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
            elif live.get("qr") or live.get("qrCode"):
                row.status = "pending_qr"
                row.qr_code = live.get("qr") or live.get("qrCode")
            if live.get("phone") or live.get("phoneNumber"):
                row.phone_number = live.get("phone") or live.get("phoneNumber")
            await db.commit()
            await db.refresh(row)
    except Exception as exc:
        openwa_note = f"OpenWA gateway unreachable ({exc})."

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
    """List approved Meta WhatsApp templates (live from WABA + built-in previews)."""
    from src.services.meta_whatsapp_client import MetaWhatsAppClient

    live_templates: List[Dict[str, Any]] = []
    source = "builtin"
    try:
        live_templates = await MetaWhatsAppClient().list_templates()
        if live_templates:
            source = "meta"
    except Exception as exc:
        logger.info("Meta list_templates fallback: %s", exc)

    by_name = {t["name"]: t for t in BUILTIN_TEMPLATES}
    by_name.update(CUSTOM_TEMPLATES)
    for tpl in live_templates:
        if tpl.get("name"):
            by_name[tpl["name"]] = tpl

    return {"source": source, "templates": list(by_name.values())}


@router.post("/templates", status_code=status.HTTP_201_CREATED)
async def create_whatsapp_template(
    request: CreateTemplateRequest,
    current_user: Dict = Depends(get_current_user),
) -> Dict[str, Any]:
    """Create a Meta WhatsApp template (submits to Meta WABA if configured and saves for preview)."""
    from src.services.meta_whatsapp_client import MetaWhatsAppClient

    if not request.body_text.strip():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Template body_text is required.")

    tpl_name = _normalize_template_name(request.name)
    components: List[Dict[str, Any]] = []
    if request.header_text.strip():
        components.append({"type": "HEADER", "format": "TEXT", "text": request.header_text.strip()})
    components.append({"type": "BODY", "text": request.body_text.strip()})
    if request.footer_text.strip():
        components.append({"type": "FOOTER", "text": request.footer_text.strip()})

    meta_submitted = False
    meta_note = ""
    tpl_status = "LOCAL_DRAFT"
    try:
        meta_resp = await MetaWhatsAppClient().create_template(
            name=tpl_name,
            body_text=request.body_text.strip(),
            category=request.category,
            language=request.language,
            header_text=request.header_text,
            footer_text=request.footer_text,
        )
        meta_submitted = True
        tpl_status = str(meta_resp.get("status") or "PENDING")
    except Exception as exc:
        meta_note = f"Saved locally for preview; Meta submission skipped/failed: {exc}"
        logger.info("Meta template creation note for %s: %s", tpl_name, exc)

    template_obj = {
        "name": tpl_name,
        "language": request.language,
        "category": request.category.upper(),
        "status": tpl_status,
        "components": components,
    }
    CUSTOM_TEMPLATES[tpl_name] = template_obj
    return {"template": template_obj, "meta_submitted": meta_submitted, "note": meta_note}


@router.post("/templates/auto-from-usecase", status_code=status.HTTP_201_CREATED)
async def auto_create_templates_from_usecase(
    current_user: Dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Dict[str, Any]:
    """Auto-create and register WhatsApp templates tailored to this workspace's use case."""
    from src.services.meta_whatsapp_client import MetaWhatsAppClient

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
    meta_submitted_count = 0
    meta_client = MetaWhatsAppClient()

    for spec in specs:
        components: List[Dict[str, Any]] = [
            {"type": "HEADER", "format": "TEXT", "text": spec["header"]},
            {"type": "BODY", "text": spec["body"]},
            {"type": "FOOTER", "text": spec["footer"]},
        ]
        tpl_status = "LOCAL_DRAFT"
        try:
            resp = await meta_client.create_template(
                name=spec["name"],
                body_text=spec["body"],
                category=spec["category"],
                language="en_US",
                header_text=spec["header"],
                footer_text=spec["footer"],
            )
            tpl_status = str(resp.get("status") or "PENDING")
            meta_submitted_count += 1
        except Exception as exc:
            logger.info("Auto-template Meta submit skipped for %s: %s", spec["name"], exc)

        obj = {
            "name": spec["name"],
            "language": "en_US",
            "category": spec["category"],
            "status": tpl_status,
            "components": components,
        }
        CUSTOM_TEMPLATES[spec["name"]] = obj
        created.append(obj)

    return {
        "count": len(created),
        "meta_submitted": meta_submitted_count,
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
    from src.database.models import Conversation, Message, User
    from src.services.meta_whatsapp_client import MetaWhatsAppClient
    from src.config.settings import settings

    tenant_id = UUID(current_user["tenant_id"])
    conversation = None
    recipient = (request.to or "").strip()
    phone_number_id = settings.META_WHATSAPP_PHONE_NUMBER_ID or None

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
        await MetaWhatsAppClient().send_template_message(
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

    rendered = request.preview_text.strip() or f"[Template: {request.template_name}]"
    saved_message = None
    if conversation is not None:
        msg = Message(
            tenant_id=tenant_id,
            conversation_id=conversation.id,
            message_id=f"tpl-{uuid.uuid4()}",
            direction="outbound",
            content=rendered,
            message_type="template",
            extra_metadata={"template_name": request.template_name, "body_params": request.body_params},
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
) -> Dict[str, Any]:
    """List Meta WhatsApp Flows registered on the configured WABA."""
    from src.services.meta_whatsapp_client import MetaWhatsAppClient

    try:
        flows = await MetaWhatsAppClient().list_flows()
        return {"source": "meta", "flows": flows}
    except Exception as exc:
        return {"source": "fallback", "flows": [], "note": str(exc)}


@router.post("/flows", status_code=status.HTTP_201_CREATED)
async def create_wa_flow(
    request: CreateWaFlowRequest,
    current_user: Dict = Depends(get_current_user),
) -> Dict[str, Any]:
    """Create a Meta WhatsApp Flow (and optionally upload its flow.json)."""
    from src.services.meta_whatsapp_client import MetaWhatsAppClient

    try:
        created = await MetaWhatsAppClient().create_flow(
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
) -> Dict[str, Any]:
    """Send an interactive Meta WhatsApp Flow to a customer."""
    from src.services.meta_whatsapp_client import MetaWhatsAppClient

    try:
        res = await MetaWhatsAppClient().send_flow_message(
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
