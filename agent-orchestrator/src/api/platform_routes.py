"""Parent console: every customer workspace, separate from any one of them."""

from datetime import datetime, timedelta
from typing import Dict, List, Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status, Request
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm.attributes import flag_modified

from src.agents.catalog import public_agents
from src.auth.jwt import create_access_token, get_platform_admin, get_platform_admin_enrollment, verify_token
from src.auth.password import verify_password
from src.billing.plans import apply_plan, plan_label, plan_value
from src.billing.usage_limits import message_limits_for_tenant
from src.billing.plan_changes import change_tenant_plan
from src.services.mfa import confirm_replay_protection, create_challenge, create_enrollment, create_recovery_codes, decrypt_secret, encrypt_secret, validate_challenge, verify_mfa
from src.services.auth_rate_limit import enforce_auth_rate_limit
from src.config.settings import settings
from src.database.connection import get_db
from src.database.models import (
    Conversation,
    FeatureRequest,
    Message,
    PlatformAdmin,
    Tenant,
    TenantStatus,
    TenantUser,
    UserRole,
    WhatsAppSession,
    Workflow,
)
from src.api.auth_routes import _auth_payload, _token_for

router = APIRouter(prefix="/platform", tags=["platform"])


class PlatformLogin(BaseModel):
    email: str
    password: str


class PlatformTwoFactorCode(BaseModel):
    challenge_token: str
    code: str


class PlatformMfaSetup(BaseModel):
    current_password: str


class PlatformMfaConfirm(BaseModel):
    code: str


class PlanChange(BaseModel):
    plan: str


class StatusChange(BaseModel):
    status: str


class TrustedChange(BaseModel):
    verified: bool


class MessageLimitsChange(BaseModel):
    included_messages_per_month: int
    additional_messages_per_month: int


VALID_GUARD_MODES = {"fast_hybrid", "strict_inline_llm", "monitor_only"}


class GuardSettingsChange(BaseModel):
    parent_guard_mode: Optional[str] = None
    builder_model: Optional[str] = None
    allowed_topics: Optional[List[str]] = None
    blocked_topics: Optional[List[str]] = None
    auto_reply_enabled: Optional[bool] = None
    auto_morning_stock_enabled: Optional[bool] = None
    allowed_auto_events: Optional[List[str]] = None


class WebsiteConnectionAdminUpdate(BaseModel):
    enabled: Optional[bool] = None
    website_url: Optional[str] = None
    username: Optional[str] = None
    password: Optional[str] = None


def _guard_settings_payload(ctx: dict) -> dict:
    guard_mode = str(ctx.get("parent_guard_mode") or "fast_hybrid").lower()
    if guard_mode not in VALID_GUARD_MODES:
        guard_mode = "fast_hybrid"
    return {
        "parent_guard_mode": guard_mode,
        "builder_model": str(ctx.get("builder_model") or ""),
        "allowed_topics": [str(t) for t in (ctx.get("allowed_topics") or []) if str(t).strip()],
        "blocked_topics": [str(t) for t in (ctx.get("blocked_topics") or []) if str(t).strip()],
        "auto_reply_enabled": bool(ctx.get("auto_reply_enabled", True)),
        "auto_morning_stock_enabled": bool(ctx.get("auto_morning_stock_enabled", True)),
        "allowed_auto_events": [str(e) for e in (ctx.get("allowed_auto_events") or []) if str(e).strip()],
    }


def _website_connection_summary(tenant: Tenant, ctx: dict) -> dict:
    cfg = dict(ctx.get("website_connection") or {})
    enabled = (
        bool(ctx["website_connection_enabled"])
        if "website_connection_enabled" in ctx
        else bool(cfg or tenant.slug == "manish-traders")
    )
    return {
        "enabled": enabled,
        "configured": bool(cfg.get("website_url") and cfg.get("username") and cfg.get("password")),
        "website_url": str(cfg.get("website_url") or ""),
        "username": str(cfg.get("username") or ""),
        "has_password": bool(cfg.get("password")),
        "last_connected_at": cfg.get("last_connected_at"),
    }


def _enum_value(value) -> str:
    return value.value if hasattr(value, "value") else str(value)


def _client_row(tenant: Tenant, team: int, workflows: int, conversations: int, messages: int) -> dict:
    limits = message_limits_for_tenant(tenant)
    return {
        "id": str(tenant.id),
        "name": tenant.name,
        "slug": tenant.slug,
        "email": tenant.email,
        "plan": plan_value(tenant.plan),
        "plan_label": str((tenant.context or {}).get("custom_plan_label") or "Custom") if (tenant.context or {}).get("billing_mode") == "custom" else plan_label(tenant.plan),
        "status": _enum_value(tenant.status),
        "max_workflows": tenant.max_workflows,
        "included_messages_per_month": limits["included_messages_per_month"],
        "additional_messages_per_month": limits["additional_messages_per_month"],
        "max_messages_per_month": limits["max_messages_per_month"],
        "use_case": (tenant.context or {}).get("use_case") or None,
        "use_case_name": (tenant.context or {}).get("use_case_name") or None,
        "team_size": team,
        "workflows": workflows,
        "conversations": conversations,
        "messages": messages,
        "created_at": tenant.created_at.isoformat() if tenant.created_at else None,
        "plan_changes": list((tenant.context or {}).get("plan_changes") or [])[-10:],
        "admin_verified_bypass": bool((tenant.context or {}).get("admin_verified_bypass")),
    }


async def _grouped_counts(db: AsyncSession, model) -> dict:
    rows = await db.execute(
        select(model.tenant_id, func.count()).group_by(model.tenant_id)
    )
    return {row[0]: int(row[1]) for row in rows.all()}


async def _load_client(db: AsyncSession, tenant_id: UUID) -> Tenant:
    tenant = await db.get(Tenant, tenant_id)
    if tenant is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Client not found")
    return tenant


@router.post("/login")
async def platform_login(request: PlatformLogin, http_request: Request, db: AsyncSession = Depends(get_db)):
    await enforce_auth_rate_limit(http_request, request.email, "platform_login", 8, 600)
    result = await db.execute(
        select(PlatformAdmin).where(PlatformAdmin.email == request.email.lower())
    )
    admin = result.scalar_one_or_none()
    if not admin or not verify_password(request.password, admin.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
        )
    admin.last_login_at = datetime.utcnow()
    if admin.mfa_enabled:
        challenge = create_challenge(
            admin,
            "platform",
            {
                "admin_id": str(admin.id),
                "email": admin.email,
                "method": "totp",
            },
        )
        await db.commit()
        return {
            "requires_2fa": True,
            "challenge_token": challenge,
            "method": "totp",
        }
    await db.commit()
    token = create_access_token(
        {
            "admin_id": str(admin.id),
            "email": admin.email,
            "scope": "platform",
            "token_version": int(admin.token_version or 0),
        },
        expires_delta=timedelta(hours=settings.JWT_EXPIRATION_HOURS),
    )
    return {
        "access_token": token,
        "token_type": "bearer",
        "admin": {
            "id": str(admin.id),
            "email": admin.email,
            "full_name": admin.full_name,
        },
    }


@router.post("/2fa/verify")
async def platform_verify_two_factor(request: PlatformTwoFactorCode, http_request: Request, db: AsyncSession = Depends(get_db)):
    payload = verify_token(request.challenge_token)
    admin = await db.get(PlatformAdmin, UUID(str(payload.get("admin_id"))))
    if admin is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid verification challenge.")
    validate_challenge(request.challenge_token, admin, "platform")
    await enforce_auth_rate_limit(http_request, admin.email, "platform_mfa", 8, 300)
    method = verify_mfa(admin, request.code)
    confirm_replay_protection(admin)
    admin.last_login_at = datetime.utcnow()
    await db.commit()
    token = create_access_token(
        {
            "admin_id": str(admin.id),
            "email": admin.email,
            "scope": "platform",
            "token_version": int(admin.token_version or 0),
            "amr": ["pwd", method],
        },
        expires_delta=timedelta(hours=settings.JWT_EXPIRATION_HOURS),
    )
    return {
        "access_token": token,
        "token_type": "bearer",
        "admin": {"id": str(admin.id), "email": admin.email, "full_name": admin.full_name},
    }


@router.get("/2fa/status")
async def platform_two_factor_status(
    current_admin: Dict = Depends(get_platform_admin_enrollment),
    db: AsyncSession = Depends(get_db),
):
    admin = await db.get(PlatformAdmin, UUID(current_admin["admin_id"]))
    return {
        "enabled": bool(admin and admin.mfa_enabled),
        "verified_at": admin.mfa_verified_at.isoformat() if admin and admin.mfa_verified_at else None,
        "recovery_codes_remaining": len(admin.mfa_recovery_hashes or []) if admin else 0,
    }


@router.post("/2fa/setup")
async def platform_setup_two_factor(
    request: PlatformMfaSetup,
    current_admin: Dict = Depends(get_platform_admin_enrollment),
    db: AsyncSession = Depends(get_db),
):
    admin = await db.get(PlatformAdmin, UUID(current_admin["admin_id"]))
    if admin is None or not verify_password(request.current_password, admin.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Current password is incorrect.")
    secret, uri, qr = create_enrollment(admin.email)
    admin.mfa_secret_encrypted = encrypt_secret(secret)
    admin.mfa_enabled = False
    await db.commit()
    return {"otpauth_uri": uri, "qr_data_url": qr}


@router.post("/2fa/confirm")
async def platform_confirm_two_factor(
    request: PlatformMfaConfirm,
    current_admin: Dict = Depends(get_platform_admin_enrollment),
    db: AsyncSession = Depends(get_db),
):
    import pyotp
    admin = await db.get(PlatformAdmin, UUID(current_admin["admin_id"]))
    if admin is None or not admin.mfa_secret_encrypted:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Start two-factor setup first.")
    if not pyotp.TOTP(decrypt_secret(admin.mfa_secret_encrypted)).verify(request.code.strip(), valid_window=1):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid verification code.")
    codes, hashes = create_recovery_codes()
    admin.mfa_enabled = True
    admin.mfa_verified_at = datetime.utcnow()
    admin.mfa_recovery_hashes = hashes
    admin.token_version = int(admin.token_version or 0) + 1
    await db.commit()
    token = create_access_token(
        {
            "admin_id": str(admin.id),
            "email": admin.email,
            "scope": "platform",
            "token_version": int(admin.token_version or 0),
            "amr": ["pwd", "totp"],
        },
        expires_delta=timedelta(hours=settings.JWT_EXPIRATION_HOURS),
    )
    return {"enabled": True, "recovery_codes": codes, "access_token": token}


@router.post("/dev-login")
async def platform_dev_login(db: AsyncSession = Depends(get_db)):
    """One-click development bypass login for the platform admin console."""
    if settings.ENVIRONMENT != "development" or not settings.ALLOW_DEV_AUTH:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Dev login is disabled.")
    result = await db.execute(select(PlatformAdmin).order_by(PlatformAdmin.created_at.asc()))
    admin = result.scalars().first()
    if admin is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="No platform admin found.")
    admin.last_login_at = datetime.utcnow()
    await db.commit()
    token = create_access_token(
        {
            "admin_id": str(admin.id),
            "email": admin.email,
            "scope": "platform",
            "token_version": int(admin.token_version or 0),
        },
        expires_delta=timedelta(hours=settings.JWT_EXPIRATION_HOURS),
    )
    return {
        "access_token": token,
        "token_type": "bearer",
        "admin": {
            "id": str(admin.id),
            "email": admin.email,
            "full_name": admin.full_name,
        },
    }


@router.get("/overview")
async def overview(
    _: Dict = Depends(get_platform_admin),
    db: AsyncSession = Depends(get_db),
):
    tenants = list((await db.execute(select(Tenant))).scalars().all())
    by_plan: dict[str, int] = {}
    by_status: dict[str, int] = {}
    for tenant in tenants:
        plan = plan_value(tenant.plan)
        state = _enum_value(tenant.status)
        by_plan[plan] = by_plan.get(plan, 0) + 1
        by_status[state] = by_status.get(state, 0) + 1

    workflow_count = int((await db.execute(select(func.count()).select_from(Workflow))).scalar_one())
    conversation_count = int((await db.execute(select(func.count()).select_from(Conversation))).scalar_one())
    message_count = int((await db.execute(select(func.count()).select_from(Message))).scalar_one())
    return {
        "clients": len(tenants),
        "by_plan": by_plan,
        "by_status": by_status,
        "workflows": workflow_count,
        "conversations": conversation_count,
        "messages": message_count,
    }


@router.get("/clients")
async def list_clients(
    _: Dict = Depends(get_platform_admin),
    db: AsyncSession = Depends(get_db),
):
    tenants = list((await db.execute(select(Tenant).order_by(Tenant.created_at.desc()))).scalars().all())
    teams = await _grouped_counts(db, TenantUser)
    workflows = await _grouped_counts(db, Workflow)
    conversations = await _grouped_counts(db, Conversation)
    messages = await _grouped_counts(db, Message)
    return [
        _client_row(
            tenant,
            teams.get(tenant.id, 0),
            workflows.get(tenant.id, 0),
            conversations.get(tenant.id, 0),
            messages.get(tenant.id, 0),
        )
        for tenant in tenants
    ]


async def _build_client_dispatch_summary(db: AsyncSession, tenant_id: UUID) -> dict:
    """Aggregate today's (IST) and 24h outbound WhatsApp dispatch stats + recent logs for a client."""
    now_utc = datetime.utcnow()
    ist_now = now_utc + timedelta(hours=5, minutes=30)
    ist_midnight_utc = (ist_now.replace(hour=0, minute=0, second=0, microsecond=0)) - timedelta(hours=5, minutes=30)
    since_24h = now_utc - timedelta(hours=24)

    rows_24h = (
        await db.execute(
            select(Message, Conversation)
            .join(Conversation, Message.conversation_id == Conversation.id)
            .where(
                Message.tenant_id == tenant_id,
                Message.direction == "outbound",
                Message.created_at >= min(ist_midnight_utc, since_24h),
            )
            .order_by(Message.created_at.desc())
        )
    ).all()

    by_event: dict[str, dict] = {}
    totals = {
        "total_today": 0,
        "sent_or_queued_today": 0,
        "queued_intraflow_today": 0,
        "skipped_or_failed_today": 0,
        "total_24h": 0,
    }
    recent: list[dict] = []

    for msg, conv in rows_24h:
        meta = msg.extra_metadata if isinstance(msg.extra_metadata, dict) else {}
        event_type = str(meta.get("event_type") or meta.get("source") or msg.message_type or "message")
        msg_status = str(meta.get("status") or "sent").lower()
        is_today = msg.created_at >= ist_midnight_utc
        if msg.created_at >= since_24h:
            totals["total_24h"] += 1

        if is_today:
            totals["total_today"] += 1
            bucket = by_event.setdefault(
                event_type,
                {
                    "event_type": event_type,
                    "sent_or_queued": 0,
                    "queued_intraflow": 0,
                    "skipped_or_failed": 0,
                    "total": 0,
                },
            )
            bucket["total"] += 1
            if msg_status in {"sent", "queued", "delivered", "read"}:
                bucket["sent_or_queued"] += 1
                totals["sent_or_queued_today"] += 1
            elif msg_status == "queued_intraflow":
                bucket["queued_intraflow"] += 1
                totals["queued_intraflow_today"] += 1
            else:
                bucket["skipped_or_failed"] += 1
                totals["skipped_or_failed_today"] += 1

        if len(recent) < 20:
            recent.append(
                {
                    "id": str(msg.id),
                    "created_at": msg.created_at.isoformat() if msg.created_at else None,
                    "event_type": event_type,
                    "status": msg_status,
                    "tag": str(meta.get("tag") or ""),
                    "group_name": str(meta.get("group_name") or ""),
                    "customer_name": conv.customer_name or "",
                    "customer_phone": conv.customer_phone or "",
                    "has_image": bool(meta.get("has_image")),
                    "note": str(meta.get("openwa_note") or meta.get("error") or meta.get("reason") or ""),
                }
            )

    sessions = (
        await db.execute(select(WhatsAppSession).where(WhatsAppSession.tenant_id == tenant_id))
    ).scalars().all()

    return {
        "date_ist": ist_now.date().isoformat(),
        "totals": totals,
        "by_event_type": sorted(by_event.values(), key=lambda x: (-x["total"], x["event_type"])),
        "recent": recent,
        "whatsapp_sessions": [
            {
                "session_id": s.session_id,
                "status": s.status,
                "phone_number": s.phone_number or "",
            }
            for s in sessions
        ],
    }


@router.get("/clients/{tenant_id}")
async def client_detail(
    tenant_id: UUID,
    _: Dict = Depends(get_platform_admin),
    db: AsyncSession = Depends(get_db),
):
    tenant = await _load_client(db, tenant_id)
    team = int((await db.execute(
        select(func.count()).select_from(TenantUser).where(TenantUser.tenant_id == tenant.id)
    )).scalar_one())
    workflows = int((await db.execute(
        select(func.count()).select_from(Workflow).where(Workflow.tenant_id == tenant.id)
    )).scalar_one())
    conversations = int((await db.execute(
        select(func.count()).select_from(Conversation).where(Conversation.tenant_id == tenant.id)
    )).scalar_one())
    messages = int((await db.execute(
        select(func.count()).select_from(Message).where(Message.tenant_id == tenant.id)
    )).scalar_one())
    row = _client_row(tenant, team, workflows, conversations, messages)
    ctx = dict(tenant.context or {})
    row["billing_mode"] = str(ctx.get("billing_mode") or "standard")
    row["guard_settings"] = _guard_settings_payload(ctx)
    row["website_connection"] = _website_connection_summary(tenant, ctx)
    row["agents"] = public_agents(tenant.context)
    from src.api.analytics_routes import build_client_dispatch_summary
    row["dispatch_summary"] = await build_client_dispatch_summary(db, tenant.id)
    return row


@router.post("/clients/{tenant_id}/plan")
async def change_client_plan(
    tenant_id: UUID,
    request: PlanChange,
    _: Dict = Depends(get_platform_admin),
    db: AsyncSession = Depends(get_db),
):
    tenant = await _load_client(db, tenant_id)
    event = await change_tenant_plan(db, tenant, request.plan, actor="platform-admin")
    return {
        "id": str(tenant.id),
        "plan": plan_value(tenant.plan),
        "plan_label": plan_label(tenant.plan),
        "plan_change": event,
    }


@router.post("/clients/{tenant_id}/status")
async def change_client_status(
    tenant_id: UUID,
    request: StatusChange,
    _: Dict = Depends(get_platform_admin),
    db: AsyncSession = Depends(get_db),
):
    tenant = await _load_client(db, tenant_id)
    try:
        tenant.status = TenantStatus(request.status)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Status must be active, suspended, or cancelled.",
        )
    await db.commit()
    return {"id": str(tenant.id), "status": _enum_value(tenant.status)}


@router.post("/clients/{tenant_id}/trusted")
async def change_client_trusted_status(
    tenant_id: UUID,
    request: TrustedChange,
    admin: Dict = Depends(get_platform_admin),
    db: AsyncSession = Depends(get_db),
):
    tenant = await _load_client(db, tenant_id)
    context = dict(tenant.context or {})
    context["admin_verified_bypass"] = bool(request.verified)
    context["admin_verified_bypass_by"] = admin["email"] if request.verified else None
    context["admin_verified_bypass_at"] = datetime.utcnow().isoformat() if request.verified else None
    tenant.context = context
    flag_modified(tenant, "context")
    await db.commit()
    return {"id": str(tenant.id), "admin_verified_bypass": bool(request.verified)}


@router.post("/clients/{tenant_id}/message-limits")
async def change_client_message_limits(
    tenant_id: UUID,
    request: MessageLimitsChange,
    admin: Dict = Depends(get_platform_admin),
    db: AsyncSession = Depends(get_db),
):
    if request.included_messages_per_month < 0 or request.additional_messages_per_month < 0:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Message limits cannot be negative.")
    if request.included_messages_per_month + request.additional_messages_per_month > 1_000_000:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Monthly message limit is too large.")
    tenant = await _load_client(db, tenant_id)
    context = dict(tenant.context or {})
    context["message_limits"] = {
        "included_messages_per_month": request.included_messages_per_month,
        "additional_messages_per_month": request.additional_messages_per_month,
        "updated_by": admin["email"],
        "updated_at": datetime.utcnow().isoformat(),
    }
    tenant.context = context
    flag_modified(tenant, "context")
    await db.commit()
    return {
        "id": str(tenant.id),
        **message_limits_for_tenant(tenant),
    }


@router.post("/clients/{tenant_id}/guard-settings")
async def update_client_guard_settings(
    tenant_id: UUID,
    request: GuardSettingsChange,
    admin: Dict = Depends(get_platform_admin),
    db: AsyncSession = Depends(get_db),
):
    tenant = await _load_client(db, tenant_id)
    ctx = dict(tenant.context or {})
    if request.parent_guard_mode is not None:
        mode = request.parent_guard_mode.strip().lower()
        if mode not in VALID_GUARD_MODES:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"parent_guard_mode must be one of: {', '.join(sorted(VALID_GUARD_MODES))}",
            )
        ctx["parent_guard_mode"] = mode
    if request.builder_model is not None:
        ctx["builder_model"] = request.builder_model.strip()[:120]
    if request.allowed_topics is not None:
        ctx["allowed_topics"] = [t.strip()[:80] for t in request.allowed_topics if isinstance(t, str) and t.strip()][:50]
    if request.blocked_topics is not None:
        ctx["blocked_topics"] = [t.strip()[:80] for t in request.blocked_topics if isinstance(t, str) and t.strip()][:50]
    if request.auto_reply_enabled is not None:
        ctx["auto_reply_enabled"] = bool(request.auto_reply_enabled)
    if request.auto_morning_stock_enabled is not None:
        ctx["auto_morning_stock_enabled"] = bool(request.auto_morning_stock_enabled)
    if request.allowed_auto_events is not None:
        ctx["allowed_auto_events"] = [
            e.strip().lower()[:64] for e in request.allowed_auto_events if isinstance(e, str) and e.strip()
        ][:20]
    ctx["guard_settings_updated_by"] = admin["email"]
    ctx["guard_settings_updated_at"] = datetime.utcnow().isoformat()
    tenant.context = ctx
    flag_modified(tenant, "context")
    await db.commit()
    await db.refresh(tenant)
    return {"id": str(tenant.id), "guard_settings": _guard_settings_payload(dict(tenant.context or {}))}


@router.post("/clients/{tenant_id}/website-connection")
async def update_client_website_connection(
    tenant_id: UUID,
    request: WebsiteConnectionAdminUpdate,
    admin: Dict = Depends(get_platform_admin),
    db: AsyncSession = Depends(get_db),
):
    tenant = await _load_client(db, tenant_id)
    ctx = dict(tenant.context or {})
    if request.enabled is not None:
        ctx["website_connection_enabled"] = bool(request.enabled)
    cfg = dict(ctx.get("website_connection") or {})
    if request.website_url is not None:
        cfg["website_url"] = request.website_url.strip().rstrip("/")
    if request.username is not None:
        cfg["username"] = request.username.strip()
    if request.password:
        cfg["password"] = request.password
    if cfg.get("website_url") or cfg.get("username") or cfg.get("password"):
        ctx["website_connection"] = cfg
    ctx["website_connection_updated_by"] = admin["email"]
    ctx["website_connection_updated_at"] = datetime.utcnow().isoformat()
    tenant.context = ctx
    flag_modified(tenant, "context")
    await db.commit()
    await db.refresh(tenant)
    return {"id": str(tenant.id), "website_connection": _website_connection_summary(tenant, dict(tenant.context or {}))}


@router.post("/clients/{tenant_id}/enter")
async def enter_client_workspace(
    tenant_id: UUID,
    admin: Dict = Depends(get_platform_admin),
    db: AsyncSession = Depends(get_db),
):
    """Open that client's dashboard with a short-lived tenant token."""
    tenant = await _load_client(db, tenant_id)
    owner = (await db.execute(
        select(TenantUser).where(
            TenantUser.tenant_id == tenant.id,
            TenantUser.role == UserRole.OWNER,
        )
    )).scalars().first()
    if owner is None:
        owner = (await db.execute(
            select(TenantUser).where(TenantUser.tenant_id == tenant.id)
        )).scalars().first()
    if owner is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="This client has no users.")
    token = _token_for(owner, tenant, impersonated_by=admin["admin_id"])
    return _auth_payload(owner, tenant, token, impersonated_by=admin["admin_id"])



class FeatureRequestStatusUpdate(BaseModel):
    status: str = Field(..., min_length=2, max_length=32)


@router.get("/feature-requests")
async def list_feature_requests(
    _: Dict = Depends(get_platform_admin),
    db: AsyncSession = Depends(get_db),
):
    """List all unimplemented user chat requests and AI-proposed solutions across workspaces."""
    rows = (
        await db.execute(
            select(FeatureRequest, Tenant)
            .join(Tenant, FeatureRequest.tenant_id == Tenant.id)
            .order_by(FeatureRequest.created_at.desc())
        )
    ).all()
    items = [
        {
            "id": str(fr.id),
            "tenant_id": str(tenant.id),
            "tenant_name": tenant.name,
            "tenant_slug": tenant.slug,
            "user_email": fr.user_email,
            "prompt": fr.prompt,
            "feasible": fr.feasible,
            "proposed_solution": fr.proposed_solution,
            "status": fr.status,
            "created_at": fr.created_at.isoformat() if fr.created_at else "",
        }
        for fr, tenant in rows
    ]
    return {"items": items}


@router.patch("/feature-requests/{tenant_id}/{request_id}")
async def update_feature_request_status(
    tenant_id: UUID,
    request_id: str,
    body: FeatureRequestStatusUpdate,
    _: Dict = Depends(get_platform_admin),
    db: AsyncSession = Depends(get_db),
):
    """Update a logged feature request status (pending, planned, implemented, dismissed)."""
    allowed = {"pending", "planned", "implemented", "dismissed"}
    new_status = body.status.strip().lower()
    if new_status not in allowed:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid status.")
    try:
        req_uuid = UUID(request_id)
    except ValueError:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid request ID.")
    fr = (
        await db.execute(
            select(FeatureRequest).where(
                FeatureRequest.id == req_uuid,
                FeatureRequest.tenant_id == tenant_id,
            )
        )
    ).scalar_one_or_none()
    if fr is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Feature request not found.")
    fr.status = new_status
    await db.commit()
    await db.refresh(fr)
    tenant = await _load_client(db, tenant_id)
    return {
        "id": str(fr.id),
        "tenant_id": str(fr.tenant_id),
        "tenant_name": tenant.name,
        "tenant_slug": tenant.slug,
        "user_email": fr.user_email,
        "prompt": fr.prompt,
        "feasible": fr.feasible,
        "proposed_solution": fr.proposed_solution,
        "status": fr.status,
        "created_at": fr.created_at.isoformat() if fr.created_at else "",
    }


@router.get("/openwa/sessions")
async def platform_list_openwa_sessions(
    _: Dict = Depends(get_platform_admin),
    db: AsyncSession = Depends(get_db),
):
    """Super-admin view of all central OpenWA sessions mapped to customer workspaces."""
    import httpx
    from src.database.models import WhatsAppSession
    from src.services.openwa_client import OpenWAClient

    tenants = {t.id: t for t in (await db.execute(select(Tenant))).scalars().all()}
    db_sessions = list((await db.execute(select(WhatsAppSession))).scalars().all())
    db_by_name = {s.session_id: s for s in db_sessions}

    client = OpenWAClient()
    live_items: list[dict] = []
    gateway_reachable = False
    gateway_error = ""
    try:
        async with httpx.AsyncClient(timeout=10.0) as http:
            resp = await http.get(f"{client.base_url}/sessions", headers=client.headers)
            resp.raise_for_status()
            raw = resp.json()
            live_items = raw.get("data") if isinstance(raw, dict) else (raw if isinstance(raw, list) else [])
            gateway_reachable = True
    except Exception as exc:
        gateway_error = str(exc)

    seen_names: set[str] = set()
    rows: list[dict] = []
    for item in live_items:
        if not isinstance(item, dict):
            continue
        name = str(item.get("name") or item.get("id") or "")
        seen_names.add(name)
        db_row = db_by_name.get(name)
        tenant = tenants.get(db_row.tenant_id) if db_row else None
        rows.append({
            "session_id": name,
            "openwa_uuid": str(item.get("id") or ""),
            "tenant_id": str(tenant.id) if tenant else None,
            "tenant_name": tenant.name if tenant else "Unassigned",
            "tenant_slug": tenant.slug if tenant else "",
            "phone": item.get("phone") or (db_row.phone_number if db_row else "") or "",
            "push_name": item.get("pushName") or "",
            "status": item.get("status") or "unknown",
            "engine_loaded": bool(item.get("engineLoaded", False)),
            "last_error": item.get("lastError") or "",
            "connected_at": item.get("connectedAt"),
            "last_active": item.get("lastActive"),
        })

    for s in db_sessions:
        if s.session_id in seen_names:
            continue
        tenant = tenants.get(s.tenant_id)
        rows.append({
            "session_id": s.session_id,
            "openwa_uuid": "",
            "tenant_id": str(tenant.id) if tenant else None,
            "tenant_name": tenant.name if tenant else "Unassigned",
            "tenant_slug": tenant.slug if tenant else "",
            "phone": s.phone_number or "",
            "push_name": "",
            "status": s.status or "not_started",
            "engine_loaded": False,
            "last_error": "",
            "connected_at": s.connected_at.isoformat() if s.connected_at else None,
            "last_active": s.last_active_at.isoformat() if s.last_active_at else None,
        })

    return {
        "gateway_reachable": gateway_reachable,
        "gateway_error": gateway_error,
        "sessions": rows,
    }


@router.post("/openwa/sessions/{session_id}/qr")
async def platform_openwa_session_qr(
    session_id: str,
    _: Dict = Depends(get_platform_admin),
):
    """Start (if needed) and return QR code for any OpenWA session from Super Admin."""
    from src.services.openwa_client import OpenWAClient

    client = OpenWAClient()
    start_resp = await client.start_session(session_id)
    state = str((start_resp or {}).get("status") or "").lower()
    qr_code = None
    if state not in {"connected", "ready", "authenticated"}:
        try:
            qr_resp = await client.get_qr_code(session_id)
            qr_code = (qr_resp or {}).get("qrCode") or (qr_resp or {}).get("qr")
        except Exception:
            qr_code = None
    return {"session_id": session_id, "status": state or "initializing", "qr_code": qr_code}


@router.post("/openwa/sessions/{session_id}/logout")
async def platform_openwa_session_logout(
    session_id: str,
    _: Dict = Depends(get_platform_admin),
    db: AsyncSession = Depends(get_db),
):
    """Disconnect an OpenWA session from Super Admin and sync DB status."""
    from src.database.models import WhatsAppSession
    from src.services.openwa_client import OpenWAClient

    await OpenWAClient().logout_session(session_id)
    row = (
        await db.execute(select(WhatsAppSession).where(WhatsAppSession.session_id == session_id))
    ).scalar_one_or_none()
    if row is not None:
        row.status = "disconnected"
        row.qr_code = None
        await db.commit()
    return {"session_id": session_id, "status": "disconnected"}


@router.get("/pricing")
async def platform_all_tenants_pricing(
    days: int = 30,
    _: Dict = Depends(get_platform_admin),
    db: AsyncSession = Depends(get_db),
):
    """Usage-based OpenWA + AI pricing summary across all tenants (Platform Admin)."""
    from src.api.analytics_routes import _to_usd, build_tenant_pricing_report, get_pricing_model

    tenants = list((await db.execute(select(Tenant).order_by(Tenant.created_at.desc()))).scalars().all())
    tenant_reports = []
    grand = {
        "total_messages": 0,
        "outbound_messages": 0,
        "inbound_messages": 0,
        "distinct_targets": 0,
        "ai_workflow_runs": 0,
        "openwa_inr": 0.0,
        "ai_inr": 0.0,
        "total_inr": 0.0,
        "meta_equivalent_inr": 0.0,
        "savings_inr": 0.0,
    }
    for t in tenants:
        rep = await build_tenant_pricing_report(db, t.id, days=days)
        s = rep["summary"]
        for k in ("total_messages", "outbound_messages", "inbound_messages", "distinct_targets", "ai_workflow_runs"):
            grand[k] += s[k]
        for k in ("openwa_inr", "ai_inr", "total_inr", "meta_equivalent_inr", "savings_inr"):
            grand[k] = round(grand[k] + s[k], 2)
        tenant_reports.append(
            {
                "tenant_id": str(t.id),
                "name": t.name,
                "slug": t.slug,
                "status": _enum_value(t.status),
                **rep,
            }
        )

    grand["openwa_usd"] = _to_usd(grand["openwa_inr"])
    grand["ai_usd"] = _to_usd(grand["ai_inr"])
    grand["total_usd"] = _to_usd(grand["total_inr"])
    grand["meta_equivalent_usd"] = _to_usd(grand["meta_equivalent_inr"])
    grand["savings_usd"] = _to_usd(grand["savings_inr"])

    return {
        "days": max(1, min(int(days or 30), 90)),
        "pricing_model": get_pricing_model(),
        "grand_summary": grand,
        "tenants": tenant_reports,
    }
