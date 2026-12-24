"""Workspace members for the team page."""

from typing import Dict
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, EmailStr
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.auth.jwt import get_current_user, require_tenant_roles
from src.auth.password import hash_password
from src.database.connection import get_db
from src.database.models import TenantUser, UserRole, UserStatus

router = APIRouter(prefix="/team", tags=["team"])


class TeamInvite(BaseModel):
    full_name: str
    email: EmailStr
    password: str
    role: str = "member"


def _row(member: TenantUser, current_id: str) -> dict:
    role = member.role.value if hasattr(member.role, "value") else str(member.role)
    member_status = member.status.value if hasattr(member.status, "value") else str(member.status)
    return {
        "id": str(member.id),
        "full_name": member.full_name or member.email,
        "email": member.email,
        "role": role,
        "status": member_status,
        "is_you": str(member.id) == current_id,
    }


@router.get("/")
async def list_team(
    current_user: Dict = Depends(require_tenant_roles("owner", "admin")),
    db: AsyncSession = Depends(get_db),
):
    tenant_id = UUID(current_user["tenant_id"])
    result = await db.execute(
        select(TenantUser).where(TenantUser.tenant_id == tenant_id).order_by(TenantUser.created_at.asc())
    )
    return [_row(member, current_user["user_id"]) for member in result.scalars().all()]


@router.post("/", status_code=status.HTTP_201_CREATED)
async def add_teammate(
    request: TeamInvite,
    current_user: Dict = Depends(require_tenant_roles("owner", "admin")),
    db: AsyncSession = Depends(get_db),
):
    if len(request.password) < 12:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Use a password of at least 12 characters.")
    role_name = request.role.lower()
    if role_name not in {"admin", "member"}:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Role must be admin or member.")
    if role_name == "admin" and current_user.get("role") != "owner":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only the workspace owner can create admins.")
    tenant_id = UUID(current_user["tenant_id"])
    email = request.email.lower()
    existing = await db.execute(
        select(TenantUser).where(TenantUser.tenant_id == tenant_id, TenantUser.email == email)
    )
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="That email is already on this team.")
    member = TenantUser(
        tenant_id=tenant_id,
        email=email,
        password_hash=hash_password(request.password),
        full_name=request.full_name.strip() or email,
        role=UserRole.ADMIN if role_name == "admin" else UserRole.MEMBER,
        status=UserStatus.ACTIVE,
    )
    db.add(member)
    await db.commit()
    await db.refresh(member)
    return _row(member, current_user["user_id"])
