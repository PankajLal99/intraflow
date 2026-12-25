"""Workspace and profile settings for the signed-in user."""

from datetime import datetime, timedelta
from typing import Dict, List, Optional
import uuid
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm.attributes import flag_modified

from src.auth.jwt import create_access_token, get_current_user, require_tenant_roles
from src.billing.plans import plan_label, plan_value
from src.billing.usage_limits import message_limits_for_tenant
from src.auth.password import hash_password, verify_password
from src.database.connection import get_db
from src.database.models import Tenant, TenantUser

router = APIRouter(prefix="/settings", tags=["settings"])

VALID_GUARD_MODES = {"fast_hybrid", "strict_inline_llm", "monitor_only"}


class SettingsUpdate(BaseModel):
    workspace_name: Optional[str] = None
    full_name: Optional[str] = None
    current_password: Optional[str] = None
    new_password: Optional[str] = None
    parent_guard_mode: Optional[str] = None
    builder_model: Optional[str] = None
    allowed_topics: Optional[List[str]] = None
    blocked_topics: Optional[List[str]] = None
    auto_reply_enabled: Optional[bool] = None
    auto_morning_stock_enabled: Optional[bool] = None
    allowed_auto_events: Optional[List[str]] = None


class MCPKeyCreate(BaseModel):
    name: str = "ChatGPT / Gemini"


def _payload(user: TenantUser, tenant: Tenant, impersonated_by: str | None = None) -> dict:
    ctx = dict(tenant.context or {})
    limits = message_limits_for_tenant(tenant)
    guard_mode = str(ctx.get("parent_guard_mode") or "fast_hybrid").lower()
    if guard_mode not in VALID_GUARD_MODES:
        guard_mode = "fast_hybrid"
    return {
        "impersonated_by": impersonated_by,
        "workspace": {
            "name": tenant.name,
            "slug": tenant.slug,
            "plan": plan_value(tenant.plan),
            "plan_label": str(ctx.get("custom_plan_label") or "Custom") if ctx.get("billing_mode") == "custom" else plan_label(tenant.plan),
            "billing_mode": str(ctx.get("billing_mode") or "standard"),
            "website_connection_enabled": (
                bool(ctx["website_connection_enabled"])
                if "website_connection_enabled" in ctx
                else bool(ctx.get("website_connection") or tenant.slug == "manish-traders")
            ),
            "status": tenant.status.value if hasattr(tenant.status, "value") else str(tenant.status),
            "max_workflows": tenant.max_workflows,
            "included_messages_per_month": limits["included_messages_per_month"],
            "additional_messages_per_month": limits["additional_messages_per_month"],
            "max_messages_per_month": limits["max_messages_per_month"],
            "use_case": ctx.get("use_case") or None,
            "use_case_name": ctx.get("use_case_name") or None,
            "business_description": ctx.get("business_description") or "",
            "tone": ctx.get("tone") or "",
            "steer": ctx.get("steer") or "",
        },
        "profile": {
            "full_name": user.full_name or "",
            "email": user.email,
            "role": user.role.value if hasattr(user.role, "value") else str(user.role),
        },
        "guard_settings": {
            "parent_guard_mode": guard_mode,
            "builder_model": str(ctx.get("builder_model") or ""),
            "allowed_topics": [str(t) for t in (ctx.get("allowed_topics") or []) if str(t).strip()],
            "blocked_topics": [str(t) for t in (ctx.get("blocked_topics") or []) if str(t).strip()],
            "auto_reply_enabled": bool(ctx.get("auto_reply_enabled", True)),
            "auto_morning_stock_enabled": bool(ctx.get("auto_morning_stock_enabled", True)),
            "allowed_auto_events": [str(e) for e in (ctx.get("allowed_auto_events") or []) if str(e).strip()],
        },
        "mcp_connect": {
            "server_url": "https://mcp.intraflow.in/mcp",
            "local_url": "http://localhost:8092/mcp",
            "keys": list(ctx.get("mcp_api_keys") or []),
        },
    }


@router.get("/")
async def get_settings(
    current_user: Dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    user = await db.get(TenantUser, UUID(current_user["user_id"]))
    tenant = await db.get(Tenant, UUID(current_user["tenant_id"]))
    if user is None or tenant is None or user.tenant_id != tenant.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Account not found")
    return _payload(user, tenant, current_user.get("impersonated_by"))


@router.put("/")
async def update_settings(
    request: SettingsUpdate,
    current_user: Dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    user = await db.get(TenantUser, UUID(current_user["user_id"]))
    tenant = await db.get(Tenant, UUID(current_user["tenant_id"]))
    if user is None or tenant is None or user.tenant_id != tenant.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Account not found")
    privileged_fields = (
        request.workspace_name is not None
        or request.parent_guard_mode is not None
        or request.builder_model is not None
        or request.allowed_topics is not None
        or request.blocked_topics is not None
        or request.auto_reply_enabled is not None
        or request.auto_morning_stock_enabled is not None
        or request.allowed_auto_events is not None
    )
    if privileged_fields and current_user.get("role") not in {"owner", "admin"}:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Owner or admin access required for workspace settings.")

    if request.workspace_name is not None:
        name = request.workspace_name.strip()
        if len(name) < 2:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Workspace name needs at least 2 characters.")
        tenant.name = name
    if request.full_name is not None:
        user.full_name = request.full_name.strip() or user.full_name
    if request.new_password:
        if not request.current_password or not verify_password(request.current_password, user.password_hash):
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Current password does not match.")
        if len(request.new_password) < 8:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Use a new password of at least 8 characters.")
        user.password_hash = hash_password(request.new_password)
        user.token_version = int(user.token_version or 0) + 1

    ctx = dict(tenant.context or {})
    ctx_changed = False
    if request.parent_guard_mode is not None:
        mode = request.parent_guard_mode.strip().lower()
        if mode not in VALID_GUARD_MODES:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"parent_guard_mode must be one of: {', '.join(sorted(VALID_GUARD_MODES))}",
            )
        ctx["parent_guard_mode"] = mode
        ctx_changed = True
    if request.builder_model is not None:
        ctx["builder_model"] = request.builder_model.strip()[:120]
        ctx_changed = True
    if request.allowed_topics is not None:
        ctx["allowed_topics"] = [t.strip()[:80] for t in request.allowed_topics if isinstance(t, str) and t.strip()][:50]
        ctx_changed = True
    if request.blocked_topics is not None:
        ctx["blocked_topics"] = [t.strip()[:80] for t in request.blocked_topics if isinstance(t, str) and t.strip()][:50]
        ctx_changed = True
    if request.auto_reply_enabled is not None:
        ctx["auto_reply_enabled"] = bool(request.auto_reply_enabled)
        ctx_changed = True
    if request.auto_morning_stock_enabled is not None:
        ctx["auto_morning_stock_enabled"] = bool(request.auto_morning_stock_enabled)
        ctx_changed = True
    if request.allowed_auto_events is not None:
        ctx["allowed_auto_events"] = [
            e.strip().lower()[:64] for e in request.allowed_auto_events if isinstance(e, str) and e.strip()
        ][:20]
        ctx_changed = True
    if ctx_changed:
        tenant.context = ctx
        flag_modified(tenant, "context")

    await db.commit()
    await db.refresh(user)
    await db.refresh(tenant)
    return _payload(user, tenant, current_user.get("impersonated_by"))


@router.post("/mcp-keys")
async def create_mcp_key(
    request: MCPKeyCreate,
    current_user: Dict = Depends(require_tenant_roles("owner", "admin")),
    db: AsyncSession = Depends(get_db),
):
    """Mint a 365-day workspace-scoped MCP API key for ChatGPT, Gemini, Claude, Cursor, or Antigravity."""
    user = await db.get(TenantUser, UUID(current_user["user_id"]))
    tenant = await db.get(Tenant, UUID(current_user["tenant_id"]))
    if user is None or tenant is None or user.tenant_id != tenant.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Account not found")

    label = (request.name or "ChatGPT / Gemini").strip()[:64] or "ChatGPT / Gemini"
    key_id = uuid.uuid4().hex[:12]
    role_str = user.role.value if hasattr(user.role, "value") else str(user.role)
    token = create_access_token(
        {
            "user_id": str(user.id),
            "tenant_id": str(tenant.id),
            "email": user.email,
            "role": role_str,
            "token_version": int(user.token_version or 0),
            "token_type": "mcp_api_key",
            "jti": key_id,
        },
        expires_delta=timedelta(days=365),
    )

    ctx = dict(tenant.context or {})
    keys = list(ctx.get("mcp_api_keys") or [])
    entry = {
        "id": key_id,
        "name": label,
        "prefix": f"{token[:10]}...{token[-6:]}",
        "created_at": datetime.utcnow().isoformat(),
        "created_by": user.email,
    }
    keys.insert(0, entry)
    ctx["mcp_api_keys"] = keys[:25]
    tenant.context = ctx
    flag_modified(tenant, "context")

    await db.commit()
    await db.refresh(tenant)
    return {
        "key": entry,
        "token": token,
        "server_url": "https://mcp.intraflow.in/mcp",
        "auto_connect_url": f"https://mcp.intraflow.in/mcp?token={token}",
        "local_auto_connect_url": f"http://localhost:8092/mcp?token={token}",
    }


@router.delete("/mcp-keys/{key_id}")
async def revoke_mcp_key(
    key_id: str,
    current_user: Dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Revoke a workspace MCP API key immediately."""
    user = await db.get(TenantUser, UUID(current_user["user_id"]))
    tenant = await db.get(Tenant, UUID(current_user["tenant_id"]))
    if user is None or tenant is None or user.tenant_id != tenant.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Account not found")

    ctx = dict(tenant.context or {})
    keys = [k for k in (ctx.get("mcp_api_keys") or []) if k.get("id") != key_id]
    revoked = list(ctx.get("revoked_mcp_jtis") or [])
    if key_id not in revoked:
        revoked.append(key_id)
    ctx["mcp_api_keys"] = keys
    ctx["revoked_mcp_jtis"] = revoked[-200:]
    tenant.context = ctx
    flag_modified(tenant, "context")

    await db.commit()
    return {"revoked": True, "key_id": key_id, "keys": keys}


class MetaTokenSetupRequest(BaseModel):
    access_token: str
    app_id: Optional[str] = None
    app_secret: Optional[str] = None
    phone_number_id: Optional[str] = None
    waba_id: Optional[str] = None
    business_id: Optional[str] = None
    sync_env: bool = True


async def _inspect_meta_token_payload(tenant: Tenant) -> dict:
    import httpx
    from src.config.settings import settings

    ctx = dict(tenant.context or {})
    tok = str(ctx.get("meta_access_token") or settings.META_WHATSAPP_TOKEN or "").strip()
    pnid = str(ctx.get("meta_phone_number_id") or settings.META_WHATSAPP_PHONE_NUMBER_ID or "").strip()
    waba_id = str(ctx.get("meta_waba_id") or settings.META_WABA_ID or "").strip()
    default_biz_id = "1107340255573609" if waba_id == "1494785562549420" else "597024933500161"
    biz_id = str(ctx.get("meta_business_id") or default_biz_id)
    partner_biz_id = str(ctx.get("meta_partner_business_id") or "597024933500161")
    api_ver = settings.META_WHATSAPP_API_VERSION or "v23.0"
    masked = f"{tok[:10]}...{tok[-6:]}" if len(tok) > 20 else ("configured" if tok else "")

    result = {
        "configured": bool(tok),
        "masked_token": masked,
        "source": "workspace" if ctx.get("meta_access_token") else ("env" if settings.META_WHATSAPP_TOKEN else "none"),
        "is_valid": False,
        "is_permanent": False,
        "token_type": "",
        "expires_at": None,
        "expires_label": "Not configured",
        "scopes": [],
        "error_message": "",
        "phone_number_id": pnid,
        "waba_id": waba_id,
        "business_id": biz_id,
        "partner_business_id": partner_biz_id,
        "phone_info": None,
        "whatsapp_manager_url": (
            f"https://business.facebook.com/latest/whatsapp_manager/phone_numbers?business_id={biz_id}&asset_id={waba_id}"
            if waba_id
            else f"https://business.facebook.com/latest/whatsapp_manager/phone_numbers?business_id={biz_id}"
        ),
        "system_users_url": f"https://business.facebook.com/latest/settings/system_users?business_id={partner_biz_id}",
    }
    if not tok:
        return result

    try:
        async with httpx.AsyncClient(timeout=12.0) as client:
            dbg = await client.get(
                f"https://graph.facebook.com/{api_ver}/debug_token",
                params={"input_token": tok, "access_token": tok},
            )
            dbg_json = dbg.json() if dbg.content else {}
            if dbg.status_code < 400 and isinstance(dbg_json.get("data"), dict):
                d = dbg_json["data"]
                is_valid = bool(d.get("is_valid"))
                exp = int(d.get("expires_at") or 0)
                is_perm = is_valid and exp == 0
                result.update(
                    {
                        "is_valid": is_valid,
                        "is_permanent": is_perm,
                        "token_type": str(d.get("type") or ""),
                        "expires_at": datetime.utcfromtimestamp(exp).isoformat() + "Z" if exp > 0 else None,
                        "expires_label": (
                            "Never (Permanent System User PAT)"
                            if is_perm
                            else (datetime.utcfromtimestamp(exp).strftime("%d %b %Y %H:%M UTC") if exp > 0 else "Invalid")
                        ),
                        "scopes": list(d.get("scopes") or []),
                        "error_message": str((d.get("error") or {}).get("message") or ""),
                    }
                )
            else:
                # Fallback check via /me in case debug_token requires same-app token
                me = await client.get(
                    f"https://graph.facebook.com/{api_ver}/me",
                    params={"fields": "id,name"},
                    headers={"Authorization": f"Bearer {tok}"},
                )
                me_json = me.json() if me.content else {}
                if me.status_code < 400 and me_json.get("id"):
                    result.update(
                        {
                            "is_valid": True,
                            "token_type": "SYSTEM_USER" if "system" in str(me_json.get("name") or "").lower() else "META_PAT",
                            "expires_label": "Active (verified via Meta Graph /me)",
                        }
                    )
                else:
                    err = (dbg_json.get("error") or me_json.get("error") or {})
                    result["error_message"] = str(err.get("message") or f"Meta Graph returned HTTP {me.status_code}")
                    result["expires_label"] = "Expired or invalid"

            if result["is_valid"] and pnid:
                p_resp = await client.get(
                    f"https://graph.facebook.com/{api_ver}/{pnid}",
                    params={
                        "fields": (
                            "id,display_phone_number,verified_name,name_status,"
                            "code_verification_status,quality_rating,status,account_mode,"
                            "platform_type,webhook_configuration,health_status"
                        )
                    },
                    headers={"Authorization": f"Bearer {tok}"},
                )
                if p_resp.status_code < 400:
                    result["phone_info"] = p_resp.json()
    except Exception as exc:
        result["error_message"] = f"Meta verification unavailable: {exc}"
    return result


@router.get("/meta-token/status")
async def get_meta_token_status(
    current_user: Dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Inspect whether the workspace's Meta WhatsApp token is active, expiring, or a permanent System User PAT."""
    tenant = await db.get(Tenant, UUID(current_user["tenant_id"]))
    if tenant is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workspace not found")
    return await _inspect_meta_token_payload(tenant)


@router.post("/meta-token")
async def save_meta_whatsapp_token(
    request: MetaTokenSetupRequest,
    current_user: Dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Validate and save a Meta WhatsApp Permanent Access Token (or exchange a short-lived token using App ID + Secret)."""
    import httpx
    from pathlib import Path
    from src.config.settings import settings

    tenant = await db.get(Tenant, UUID(current_user["tenant_id"]))
    if tenant is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workspace not found")

    raw_tok = (request.access_token or "").strip()
    if len(raw_tok) < 20:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Paste a valid Meta access token (starts with EAA...).")

    api_ver = settings.META_WHATSAPP_API_VERSION or "v23.0"
    final_token = raw_tok
    exchanged = False

    async with httpx.AsyncClient(timeout=15.0) as client:
        if request.app_id and request.app_secret:
            ex = await client.get(
                f"https://graph.facebook.com/{api_ver}/oauth/access_token",
                params={
                    "grant_type": "fb_exchange_token",
                    "client_id": request.app_id.strip(),
                    "client_secret": request.app_secret.strip(),
                    "fb_exchange_token": raw_tok,
                },
            )
            ex_json = ex.json() if ex.content else {}
            if ex.status_code >= 400 or not ex_json.get("access_token"):
                err_msg = (ex_json.get("error") or {}).get("message") or ex.text[:300]
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=f"Meta token exchange failed: {err_msg}")
            final_token = str(ex_json["access_token"]).strip()
            exchanged = True

        me = await client.get(
            f"https://graph.facebook.com/{api_ver}/me",
            params={"fields": "id,name"},
            headers={"Authorization": f"Bearer {final_token}"},
        )
        if me.status_code >= 400:
            me_json = me.json() if me.content else {}
            err_msg = (me_json.get("error") or {}).get("message") or me.text[:300]
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=f"Meta rejected this token: {err_msg}")

    ctx = dict(tenant.context or {})
    ctx["meta_access_token"] = final_token
    if request.phone_number_id and request.phone_number_id.strip():
        ctx["meta_phone_number_id"] = request.phone_number_id.strip()
    if request.waba_id and request.waba_id.strip():
        ctx["meta_waba_id"] = request.waba_id.strip()
    if request.business_id and request.business_id.strip():
        ctx["meta_business_id"] = request.business_id.strip()
    tenant.context = ctx
    flag_modified(tenant, "context")
    await db.commit()
    await db.refresh(tenant)

    if request.sync_env:
        settings.META_WHATSAPP_TOKEN = final_token
        if request.phone_number_id and request.phone_number_id.strip():
            settings.META_WHATSAPP_PHONE_NUMBER_ID = request.phone_number_id.strip()
        if request.waba_id and request.waba_id.strip():
            settings.META_WABA_ID = request.waba_id.strip()
        if tenant.slug == "manish-traders":
            env_file = Path(__file__).resolve().parents[2] / ".env"
            if env_file.exists():
                updates = {"META_WHATSAPP_TOKEN": final_token}
                if request.phone_number_id and request.phone_number_id.strip():
                    updates["META_WHATSAPP_PHONE_NUMBER_ID"] = request.phone_number_id.strip()
                if request.waba_id and request.waba_id.strip():
                    updates["META_WABA_ID"] = request.waba_id.strip()
                lines = [
                    ln for ln in env_file.read_text().splitlines()
                    if not any(ln.startswith(f"{k}=") for k in updates)
                ]
                for k, v in updates.items():
                    lines.append(f"{k}={v}")
                env_file.write_text("\n".join(lines) + "\n")

    status_payload = await _inspect_meta_token_payload(tenant)
    status_payload["saved"] = True
    status_payload["exchanged"] = exchanged
    return status_payload


class WebsiteConnectionRequest(BaseModel):
    website_url: Optional[str] = None
    username: Optional[str] = None
    password: Optional[str] = None


async def _login_website(website_url: str, username: str, password: str) -> str:
    import httpx

    base = website_url.strip().rstrip("/")
    async with httpx.AsyncClient(timeout=15.0) as client:
        resp = await client.post(
            f"{base}/api/v1/auth/login/",
            json={"username": username.strip(), "password": password},
        )
    if resp.status_code >= 400:
        detail = ""
        try:
            body = resp.json()
            detail = str(body.get("detail") or body.get("error") or resp.text[:200])
        except Exception:
            detail = resp.text[:200]
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Website login failed ({resp.status_code}): {detail}",
        )
    data = resp.json() if resp.content else {}
    access = str(data.get("access") or "").strip()
    if not access:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Website login succeeded but returned no access token.",
        )
    return access


async def _inspect_website_connection(tenant: Tenant) -> dict:
    import httpx

    ctx = dict(tenant.context or {})
    cfg = dict(ctx.get("website_connection") or {})
    website_url = str(cfg.get("website_url") or "").strip().rstrip("/")
    username = str(cfg.get("username") or "").strip()
    password = str(cfg.get("password") or "")
    last_connected_at = cfg.get("last_connected_at")
    if not website_url or not username or not password:
        return {
            "configured": False,
            "website_url": website_url,
            "username": username,
            "has_password": bool(password),
            "auth_ok": False,
            "connected": False,
            "http_status": None,
            "error": "Website URL, username, or password not configured.",
            "last_connected_at": last_connected_at,
        }
    try:
        access = await _login_website(website_url, username, password)
    except HTTPException as exc:
        return {
            "configured": True,
            "website_url": website_url,
            "username": username,
            "has_password": True,
            "auth_ok": False,
            "connected": False,
            "http_status": None,
            "error": str(exc.detail),
            "last_connected_at": last_connected_at,
        }
    except Exception as exc:
        return {
            "configured": True,
            "website_url": website_url,
            "username": username,
            "has_password": True,
            "auth_ok": False,
            "connected": False,
            "http_status": None,
            "error": f"Could not reach website: {exc}",
            "last_connected_at": last_connected_at,
        }

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.get(
                f"{website_url}/api/v1/waba/intraflow-connection/",
                headers={"Authorization": f"Bearer {access}"},
            )
        if resp.status_code >= 400:
            return {
                "configured": True,
                "website_url": website_url,
                "username": username,
                "has_password": True,
                "auth_ok": True,
                "connected": False,
                "http_status": resp.status_code,
                "error": resp.text[:250],
                "last_connected_at": last_connected_at,
            }
        payload = resp.json() if resp.content else {}
        return {
            "configured": True,
            "website_url": website_url,
            "username": username,
            "has_password": True,
            "auth_ok": True,
            "connected": bool(payload.get("connected")),
            "http_status": payload.get("http_status"),
            "intraflow_api_url": payload.get("intraflow_api_url"),
            "error": payload.get("error"),
            "last_connected_at": last_connected_at,
        }
    except Exception as exc:
        return {
            "configured": True,
            "website_url": website_url,
            "username": username,
            "has_password": True,
            "auth_ok": True,
            "connected": False,
            "http_status": None,
            "error": f"Status check failed: {exc}",
            "last_connected_at": last_connected_at,
        }


@router.get("/website-connection")
async def get_website_connection_status(
    current_user: Dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    tenant = await db.get(Tenant, UUID(current_user["tenant_id"]))
    if tenant is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workspace not found")
    return await _inspect_website_connection(tenant)


@router.post("/website-connection/connect")
async def auto_connect_website(
    request: WebsiteConnectionRequest,
    current_user: Dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    import httpx

    require_tenant_roles(current_user, {"admin", "owner"})
    user = await db.get(TenantUser, UUID(current_user["user_id"]))
    tenant = await db.get(Tenant, UUID(current_user["tenant_id"]))
    if user is None or tenant is None or user.tenant_id != tenant.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Account not found")

    ctx = dict(tenant.context or {})
    saved_cfg = dict(ctx.get("website_connection") or {})
    website_url = str(request.website_url or saved_cfg.get("website_url") or "").strip().rstrip("/")
    username = str(request.username or saved_cfg.get("username") or "").strip()
    password = request.password if (request.password is not None and request.password != "") else str(saved_cfg.get("password") or "")

    if not website_url or not username or not password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Website URL, username, and password are required.",
        )

    access = await _login_website(website_url, username, password)
    new_pat = create_access_token(
        {
            "user_id": str(user.id),
            "tenant_id": str(tenant.id),
            "email": user.email,
            "role": "admin",
            "scope": "tenant",
        },
        expires_delta=timedelta(days=365),
    )

    try:
        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.post(
                f"{website_url}/api/v1/waba/intraflow-connection/",
                headers={"Authorization": f"Bearer {access}"},
                json={"intraflow_pat": new_pat},
            )
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Could not reach website: {exc}",
        )

    if resp.status_code >= 400:
        detail = ""
        try:
            body = resp.json()
            detail = str(body.get("detail") or body.get("error") or resp.text[:250])
        except Exception:
            detail = resp.text[:250]
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Website rejected auto-connect ({resp.status_code}): {detail}",
        )

    now_iso = datetime.utcnow().isoformat() + "Z"
    ctx["website_connection"] = {
        "website_url": website_url,
        "username": username,
        "password": password,
        "last_connected_at": now_iso,
    }
    tenant.context = ctx
    flag_modified(tenant, "context")
    await db.commit()
    await db.refresh(tenant)

    res_body = resp.json() if resp.content else {}
    return {
        "configured": True,
        "website_url": website_url,
        "username": username,
        "has_password": True,
        "auth_ok": True,
        "connected": bool(res_body.get("connected", True)),
        "http_status": res_body.get("http_status", 200),
        "intraflow_api_url": res_body.get("intraflow_api_url"),
        "error": res_body.get("error"),
        "last_connected_at": now_iso,
        "saved": True,
    }


@router.delete("/website-connection")
async def disconnect_website_connection(
    current_user: Dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    require_tenant_roles(current_user, {"admin", "owner"})
    tenant = await db.get(Tenant, UUID(current_user["tenant_id"]))
    if tenant is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workspace not found")
    ctx = dict(tenant.context or {})
    ctx.pop("website_connection", None)
    tenant.context = ctx
    flag_modified(tenant, "context")
    await db.commit()
    return {"configured": False, "connected": False}
