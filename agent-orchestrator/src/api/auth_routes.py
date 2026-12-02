"""
Authentication API routes
"""

import logging
import uuid
from datetime import datetime, timedelta
from uuid import UUID
from fastapi import APIRouter, HTTPException, status, Depends
from pydantic import BaseModel, EmailStr
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.billing.plans import apply_plan, plan_label, public_plans, resolve_plan
from src.database.connection import get_db
from src.database.models import Tenant, TenantUser, TenantStatus, UserRole, UserStatus
from src.auth.jwt import create_access_token, get_current_user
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
    plan: str


class PlanRequest(BaseModel):
    """Plan chosen before the workspace unlocks."""
    plan: str


class LoginRequest(BaseModel):
    """Login request model"""
    email: str
    password: str


class AuthResponse(BaseModel):
    """Authentication response model"""
    access_token: str
    token_type: str = "bearer"
    user: dict
    tenant: dict


def _token_for(user: TenantUser, tenant: Tenant, impersonated_by: str | None = None) -> str:
    claims = {
        "user_id": str(user.id),
        "tenant_id": str(tenant.id),
        "email": user.email,
        "role": user.role.value,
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
) -> AuthResponse:
    tenant_payload = {
        "id": str(tenant.id),
        "name": tenant.name,
        "slug": tenant.slug,
        "plan": tenant.plan.value,
        "plan_label": plan_label(tenant.plan),
        "status": tenant.status.value,
        "use_case": (tenant.context or {}).get("use_case") or None,
        "use_case_name": (tenant.context or {}).get("use_case_name") or None,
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
        },
        tenant=tenant_payload,
    )


@router.post("/signup", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
async def signup(
    request: SignupRequest,
    db: AsyncSession = Depends(get_db),
):
    """Register a new tenant and owner user."""
    try:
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

        user = TenantUser(
            tenant_id=tenant.id,
            email=request.email,
            password_hash=hash_password(request.password),
            full_name=request.full_name or request.tenant_name,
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


@router.post("/login", response_model=AuthResponse)
async def login(
    request: LoginRequest,
    db: AsyncSession = Depends(get_db),
):
    """Login with email and password."""
    try:
        result = await db.execute(
            select(TenantUser).where(TenantUser.email == request.email)
        )
        user = result.scalar_one_or_none()

        if not user or (
            settings.ENVIRONMENT != "development"
            and not verify_password(request.password, user.password_hash)
        ):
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


@router.post("/plan", response_model=AuthResponse)
async def choose_plan(
    request: PlanRequest,
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Set the workspace plan. This unlocks the customer dashboard."""
    user = await db.get(TenantUser, UUID(current_user["user_id"]))
    tenant = await db.get(Tenant, UUID(current_user["tenant_id"]))
    if user is None or tenant is None or user.tenant_id != tenant.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Account not found")
    try:
        apply_plan(tenant, request.plan)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Choose Starter, Professional, or Enterprise.",
        )
    await db.commit()
    await db.refresh(tenant)
    impersonated_by = current_user.get("impersonated_by")
    return _auth_payload(user, tenant, _token_for(user, tenant, impersonated_by), impersonated_by)


@router.post("/dev-login", response_model=AuthResponse)
async def dev_login(db: AsyncSession = Depends(get_db)):
    """One-click development bypass login for a customer workspace."""
    if settings.ENVIRONMENT != "development":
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
