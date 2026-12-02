"""Workspace and profile settings for the signed-in user."""

from typing import Dict, Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from src.auth.jwt import get_current_user
from src.billing.plans import plan_label, plan_value
from src.auth.password import hash_password, verify_password
from src.database.connection import get_db
from src.database.models import Tenant, TenantUser

router = APIRouter(prefix="/settings", tags=["settings"])


class SettingsUpdate(BaseModel):
    workspace_name: Optional[str] = None
    full_name: Optional[str] = None
    current_password: Optional[str] = None
    new_password: Optional[str] = None


def _payload(user: TenantUser, tenant: Tenant, impersonated_by: str | None = None) -> dict:
    return {
        "impersonated_by": impersonated_by,
        "workspace": {
            "name": tenant.name,
            "slug": tenant.slug,
            "plan": plan_value(tenant.plan),
            "plan_label": plan_label(tenant.plan),
            "status": tenant.status.value if hasattr(tenant.status, "value") else str(tenant.status),
            "max_workflows": tenant.max_workflows,
            "max_messages_per_month": tenant.max_messages_per_month,
            "use_case": (tenant.context or {}).get("use_case") or None,
            "use_case_name": (tenant.context or {}).get("use_case_name") or None,
            "business_description": (tenant.context or {}).get("business_description") or "",
            "tone": (tenant.context or {}).get("tone") or "",
        },
        "profile": {
            "full_name": user.full_name or "",
            "email": user.email,
            "role": user.role.value if hasattr(user.role, "value") else str(user.role),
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

    await db.commit()
    await db.refresh(user)
    await db.refresh(tenant)
    return _payload(user, tenant, current_user.get("impersonated_by"))
