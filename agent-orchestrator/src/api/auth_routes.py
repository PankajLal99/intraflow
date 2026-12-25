"""
Authentication API routes
"""

import logging
import uuid
from datetime import datetime, timedelta
from uuid import UUID
from fastapi import APIRouter, HTTPException, status, Depends, Request
from pydantic import BaseModel, EmailStr
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.billing.plans import apply_plan, plan_label, public_plans, resolve_plan
from src.billing.plan_changes import change_tenant_plan
from src.database.connection import get_db
from src.database.models import Tenant, TenantUser, TenantStatus, UserRole, UserStatus, WhatsAppSession
from src.auth.jwt import create_access_token, get_current_user, require_tenant_roles, verify_token
from src.services.mfa import confirm_replay_protection, create_challenge, create_enrollment, create_recovery_codes, decrypt_secret, encrypt_secret, hash_code, validate_challenge, verify_mfa
from src.services.phone_otp import (
    check_inbound_hi_and_verify,
    create_inbound_hi_challenge,
    normalize_phone,
    send_phone_otp,
    verify_phone_otp,
)
from src.services.auth_rate_limit import enforce_auth_rate_limit
from src.auth.password import hash_password, verify_password
from src.config.settings import settings

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/auth", tags=["authentication"])


@router.get("/plans")
async def list_plans():
    """Plans a customer can choose. Payment is not collected here."""
    return public_plans()


class SignupRequest(BaseModel):
    """Signup request model"""
    tenant_name: str
    email: EmailStr
    password: str
    full_name: str | None = None
    phone_number: str | None = None
    plan: str


class PlanRequest(BaseModel):
    """Plan chosen before the workspace unlocks."""
    plan: str


class LoginRequest(BaseModel):
    """Login request model"""
    email: str
    password: str


class TwoFactorCode(BaseModel):
    challenge_token: str
    code: str


class EnrollTwoFactor(BaseModel):
    current_password: str


class ConfirmTwoFactor(BaseModel):
    code: str


class DisableTwoFactor(BaseModel):
    current_password: str
    code: str


class PhoneOtpRequest(BaseModel):
    phone_number: str


class PhoneOtpVerify(BaseModel):
    phone_number: str
    code: str


class AuthResponse(BaseModel):
    """Authentication response model"""
    access_token: str
    token_type: str = "bearer"
    user: dict
    tenant: dict
    plan_change: dict | None = None


def _token_for(user: TenantUser, tenant: Tenant, impersonated_by: str | None = None) -> str:
    claims = {
        "user_id": str(user.id),
        "tenant_id": str(tenant.id),
        "email": user.email,
        "role": user.role.value,
        "phone_number": user.phone_number,
        "phone_verified_at": user.phone_verified_at.isoformat() if user.phone_verified_at else None,
        "token_version": int(user.token_version or 0),
        "scope": "tenant",
    }
    if impersonated_by:
        claims["impersonated_by"] = impersonated_by
    hours = 2 if impersonated_by else settings.JWT_EXPIRATION_HOURS
    return create_access_token(claims, expires_delta=timedelta(hours=hours))


def _auth_payload(
    user: TenantUser,
    tenant: Tenant,
    access_token: str,
    impersonated_by: str | None = None,
    plan_change: dict | None = None,
) -> AuthResponse:
    tenant_payload = {
        "id": str(tenant.id),
        "name": tenant.name,
        "slug": tenant.slug,
        "plan": tenant.plan.value,
        "plan_label": str((tenant.context or {}).get("custom_plan_label") or "Custom") if (tenant.context or {}).get("billing_mode") == "custom" else plan_label(tenant.plan),
        "status": tenant.status.value,
        "use_case": (tenant.context or {}).get("use_case") or None,
        "use_case_name": (tenant.context or {}).get("use_case_name") or None,
        "admin_verified_bypass": bool((tenant.context or {}).get("admin_verified_bypass")),
    }
    if impersonated_by:
        tenant_payload["impersonated_by"] = impersonated_by
    return AuthResponse(
        access_token=access_token,
        user={
            "id": str(user.id),
            "email": user.email,
            "full_name": user.full_name,
            "role": user.role.value,
            "phone_number": user.phone_number,
            "phone_verified_at": user.phone_verified_at.isoformat() if user.phone_verified_at else None,
            "mfa_enabled": bool(user.mfa_enabled),
        },
        tenant=tenant_payload,
        plan_change=plan_change,
    )


@router.post("/signup", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
async def signup(
    request: SignupRequest,
    http_request: Request,
    db: AsyncSession = Depends(get_db),
):
    """Register a new tenant and owner user."""
    try:
        await enforce_auth_rate_limit(http_request, request.email, "signup", 8, 3600)
        if len(request.password) < 12:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Use a password of at least 12 characters.")
        existing_user = await db.execute(
            select(TenantUser).where(TenantUser.email == request.email)
        )
        if existing_user.scalar_one_or_none():
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Email already registered",
            )

        tenant_slug = request.tenant_name.lower().replace(" ", "-")
        existing_tenant = await db.execute(
            select(Tenant).where(Tenant.slug == tenant_slug)
        )
        if existing_tenant.scalar_one_or_none():
            tenant_slug = f"{tenant_slug}-{str(uuid.uuid4())[:8]}"

        try:
            resolve_plan(request.plan)
        except ValueError:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Choose Starter, Professional, or Enterprise.",
            )

        tenant = Tenant(
            name=request.tenant_name,
            slug=tenant_slug,
            email=request.email,
            status=TenantStatus.ACTIVE,
        )
        apply_plan(tenant, request.plan)
        db.add(tenant)
        await db.flush()

        normalized_phone = normalize_phone(request.phone_number) if request.phone_number else None
        if normalized_phone:
            phone_exists = await db.execute(select(TenantUser).where(TenantUser.phone_number == normalized_phone))
            if phone_exists.scalar_one_or_none():
                raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="That phone number is already registered.")
        user = TenantUser(
            tenant_id=tenant.id,
            email=request.email,
            password_hash=hash_password(request.password),
            full_name=request.full_name or request.tenant_name,
            phone_number=normalized_phone,
            role=UserRole.OWNER,
            status=UserStatus.ACTIVE,
        )
        db.add(user)
        await db.commit()
        await db.refresh(tenant)
        await db.refresh(user)

        access_token = _token_for(user, tenant)
        logger.info(f"New tenant created: {tenant.name} ({tenant.id})")
        return _auth_payload(user, tenant, access_token)
    except HTTPException:
        raise
    except Exception as e:
        await db.rollback()
        logger.error(f"Signup error: {str(e)}", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to create account",
        )


@router.post("/login")
async def login(
    request: LoginRequest,
    http_request: Request,
    db: AsyncSession = Depends(get_db),
):
    """Login with email and password."""
    try:
        await enforce_auth_rate_limit(http_request, request.email, "login", 10, 600)
        result = await db.execute(
            select(TenantUser).where(TenantUser.email == request.email)
        )
        user = result.scalar_one_or_none()

        if not user or not verify_password(request.password, user.password_hash):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid email or password",
            )

        if user.status != UserStatus.ACTIVE:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Account is not active",
            )

        tenant_result = await db.execute(select(Tenant).where(Tenant.id == user.tenant_id))
        tenant = tenant_result.scalar_one()

        if tenant.status != TenantStatus.ACTIVE:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Tenant account is not active",
            )

        if user.mfa_enabled:
            challenge = create_challenge(
                user,
                "tenant",
                {
                    "user_id": str(user.id),
                    "tenant_id": str(tenant.id),
                    "email": user.email,
                    "method": "totp",
                },
            )
            await db.commit()
            return {"requires_2fa": True, "challenge_token": challenge, "method": "totp"}
        if (
            user.phone_verified_at
            and user.phone_number
            and bool(settings.OPENWA_OTP_SESSION_ID)
            and not (tenant.context or {}).get("admin_verified_bypass")
        ):
            await send_phone_otp(str(user.id), user.phone_number)
            challenge = create_challenge(
                user,
                "tenant",
                {
                    "user_id": str(user.id),
                    "tenant_id": str(tenant.id),
                    "email": user.email,
                    "method": "whatsapp_otp",
                },
            )
            await db.commit()
            return {
                "requires_2fa": True,
                "challenge_token": challenge,
                "method": "whatsapp_otp",
                "masked_phone": f"••••{user.phone_number[-4:]}",
            }

        access_token = _token_for(user, tenant)
        user.last_login_at = datetime.utcnow()
        await db.commit()
        logger.info(f"User logged in: {user.email}")
        return _auth_payload(user, tenant, access_token)
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Login error: {str(e)}", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Login failed",
        )


@router.post("/2fa/verify")
async def verify_login_two_factor(request: TwoFactorCode, http_request: Request, db: AsyncSession = Depends(get_db)):
    from jose import JWTError
    try:
        payload = verify_token(request.challenge_token)
        user = await db.get(TenantUser, UUID(str(payload.get("user_id"))))
    except (JWTError, ValueError, TypeError):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid verification challenge.")
    if user is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid verification challenge.")
    validate_challenge(request.challenge_token, user, "tenant")
    await enforce_auth_rate_limit(http_request, user.email, "mfa", 8, 300)
    method = str(payload.get("method") or "totp")
    if method == "whatsapp_otp":
        await verify_phone_otp(str(user.id), user.phone_number or "", request.code)
    else:
        method = verify_mfa(user, request.code)
    confirm_replay_protection(user)
    tenant = await db.get(Tenant, user.tenant_id)
    user.last_login_at = datetime.utcnow()
    await db.commit()
    result = _auth_payload(user, tenant, _token_for(user, tenant))
    return {**result.model_dump(), "mfa_method": method}


@router.post("/2fa/phone/request")
async def request_phone_verification(
    request: PhoneOtpRequest,
    http_request: Request,
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if not settings.OPENWA_OTP_SESSION_ID:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="WhatsApp verification is temporarily disabled until the platform sender is connected.",
        )
    user = await db.get(TenantUser, UUID(current_user["user_id"]))
    phone = normalize_phone(request.phone_number)
    await enforce_auth_rate_limit(http_request, phone, "phone_otp_request", 3, 600)
    existing = await db.execute(
        select(TenantUser).where(TenantUser.phone_number == phone, TenantUser.id != user.id)
    )
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="That phone number is already registered.")
    user.phone_number = phone
    await db.commit()
    await send_phone_otp(str(user.id), phone)
    return {"status": "sent", "masked_phone": f"••••{phone[-4:]}", "expires_in": 300}


@router.post("/2fa/phone/verify")
async def verify_phone_number(
    request: PhoneOtpVerify,
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    user = await db.get(TenantUser, UUID(current_user["user_id"]))
    phone = await verify_phone_otp(str(user.id), request.phone_number, request.code)
    user.phone_number = phone
    user.phone_verified_at = datetime.utcnow()
    await db.commit()
    return {
        "verified": True,
        "phone_number": phone,
        "verified_at": user.phone_verified_at.isoformat(),
    }


@router.post("/2fa/phone/hi-challenge")
async def create_phone_hi_challenge(
    request: PhoneOtpRequest,
    http_request: Request,
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Generate a QR + wa.me link so the user sends Hi first (zero-spam verification)."""
    if not settings.OPENWA_OTP_SESSION_ID:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="WhatsApp verification is temporarily disabled until the platform sender is connected.",
        )
    user = await db.get(TenantUser, UUID(current_user["user_id"]))
    phone = normalize_phone(request.phone_number)
    await enforce_auth_rate_limit(http_request, phone, "phone_hi_challenge", 5, 600)
    existing = await db.execute(
        select(TenantUser).where(TenantUser.phone_number == phone, TenantUser.id != user.id)
    )
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="That phone number is already registered.")
    user.phone_number = phone
    await db.commit()

    sender_row = (
        await db.execute(
            select(WhatsAppSession).where(WhatsAppSession.session_id == settings.OPENWA_OTP_SESSION_ID)
        )
    ).scalars().first()
    db_fallback = sender_row.phone_number if sender_row else None
    return await create_inbound_hi_challenge(str(user.id), phone, db_phone_fallback=db_fallback)


@router.post("/2fa/phone/hi-check")
async def check_phone_hi_challenge(
    request: PhoneOtpRequest,
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Check if the user's phone number sent Hi / verification code to the platform WhatsApp."""
    user = await db.get(TenantUser, UUID(current_user["user_id"]))
    result = await check_inbound_hi_and_verify(str(user.id), request.phone_number)
    if result.get("verified"):
        user.phone_number = result["phone_number"]
        user.phone_verified_at = datetime.utcnow()
        await db.commit()
        result["verified_at"] = user.phone_verified_at.isoformat()
    return result


@router.get("/2fa/status")
async def two_factor_status(current_user: dict = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    user = await db.get(TenantUser, UUID(current_user["user_id"]))
    tenant = await db.get(Tenant, UUID(current_user["tenant_id"]))
    return {
        "enabled": bool(user and user.mfa_enabled),
        "verified_at": user.mfa_verified_at.isoformat() if user and user.mfa_verified_at else None,
        "recovery_codes_remaining": len(user.mfa_recovery_hashes or []) if user else 0,
        "phone_number": user.phone_number if user else None,
        "phone_verified_at": user.phone_verified_at.isoformat() if user and user.phone_verified_at else None,
        "admin_verified_bypass": bool((tenant.context or {}).get("admin_verified_bypass")) if tenant else False,
        "phone_verification_configured": bool(settings.OPENWA_OTP_SESSION_ID),
        "phone_verification_required": bool(settings.OPENWA_OTP_SESSION_ID)
        and not bool((tenant.context or {}).get("admin_verified_bypass")),
    }


@router.post("/2fa/setup")
async def setup_two_factor(
    request: EnrollTwoFactor,
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    user = await db.get(TenantUser, UUID(current_user["user_id"]))
    if user is None or not verify_password(request.current_password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Current password is incorrect.")
    secret, uri, qr = create_enrollment(user.email)
    user.mfa_secret_encrypted = encrypt_secret(secret)
    user.mfa_enabled = False
    user.mfa_verified_at = None
    await db.commit()
    return {"otpauth_uri": uri, "qr_data_url": qr}


@router.post("/2fa/confirm")
async def confirm_two_factor_setup(
    request: ConfirmTwoFactor,
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    import pyotp
    user = await db.get(TenantUser, UUID(current_user["user_id"]))
    if user is None or not user.mfa_secret_encrypted:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Start two-factor setup first.")
    if not pyotp.TOTP(decrypt_secret(user.mfa_secret_encrypted)).verify(request.code.strip(), valid_window=1):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid verification code.")
    recovery, hashes = create_recovery_codes()
    user.mfa_enabled = True
    user.mfa_verified_at = datetime.utcnow()
    user.mfa_recovery_hashes = hashes
    user.token_version = int(user.token_version or 0) + 1
    await db.commit()
    tenant = await db.get(Tenant, user.tenant_id)
    return {
        "enabled": True,
        "recovery_codes": recovery,
        "access_token": _token_for(user, tenant),
    }


@router.post("/2fa/disable")
async def disable_two_factor(
    request: DisableTwoFactor,
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    user = await db.get(TenantUser, UUID(current_user["user_id"]))
    if user is None or not verify_password(request.current_password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Current password is incorrect.")
    verify_mfa(user, request.code)
    user.mfa_enabled = False
    user.mfa_secret_encrypted = None
    user.mfa_verified_at = None
    user.mfa_last_used_step = None
    user.mfa_recovery_hashes = []
    user.token_version = int(user.token_version or 0) + 1
    await db.commit()
    tenant = await db.get(Tenant, user.tenant_id)
    return {"enabled": False, "access_token": _token_for(user, tenant)}


@router.post("/plan", response_model=AuthResponse)
async def choose_plan(
    request: PlanRequest,
    current_user: dict = Depends(require_tenant_roles("owner", "admin")),
    db: AsyncSession = Depends(get_db),
):
    """Set the workspace plan. This unlocks the customer dashboard."""
    user = await db.get(TenantUser, UUID(current_user["user_id"]))
    tenant = await db.get(Tenant, UUID(current_user["tenant_id"]))
    if user is None or tenant is None or user.tenant_id != tenant.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Account not found")
    event = await change_tenant_plan(
        db,
        tenant,
        request.plan,
        actor=f"customer:{user.email}",
    )
    impersonated_by = current_user.get("impersonated_by")
    return _auth_payload(
        user,
        tenant,
        _token_for(user, tenant, impersonated_by),
        impersonated_by,
        plan_change=event,
    )


@router.post("/dev-login", response_model=AuthResponse)
async def dev_login(db: AsyncSession = Depends(get_db)):
    """One-click development bypass login for a customer workspace."""
    if settings.ENVIRONMENT != "development" or not settings.ALLOW_DEV_AUTH:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Dev login is disabled.")

    res = await db.execute(
        select(TenantUser)
        .where(TenantUser.status == UserStatus.ACTIVE)
        .order_by(TenantUser.created_at.asc())
    )
    users = list(res.scalars().all())
    user = next((u for u in users if u.email == "demo.intraflow@gmail.com"), users[0] if users else None)

    if user is None:
        tenant = Tenant(
            name="Dev Workspace",
            slug=f"dev-workspace-{uuid.uuid4().hex[:6]}",
            email="dev@intraflow.local",
            status=TenantStatus.ACTIVE,
        )
        apply_plan(tenant, "professional")
        db.add(tenant)
        await db.flush()
        user = TenantUser(
            tenant_id=tenant.id,
            email="dev@intraflow.local",
            password_hash=hash_password("dev-password"),
            full_name="Dev User",
            role=UserRole.OWNER,
            status=UserStatus.ACTIVE,
        )
        db.add(user)
        await db.commit()
        await db.refresh(tenant)
        await db.refresh(user)
    else:
        tenant = await db.get(Tenant, user.tenant_id)

    user.last_login_at = datetime.utcnow()
    await db.commit()
    return _auth_payload(user, tenant, _token_for(user, tenant))
