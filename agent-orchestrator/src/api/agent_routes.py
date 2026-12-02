"""Per-workspace agent switches."""

from typing import Dict
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from src.agents.catalog import AGENTS, enabled_map, public_agents
from src.auth.jwt import get_current_user
from src.database.connection import get_db
from src.database.models import Tenant

router = APIRouter(prefix="/agents", tags=["agents"])


class AgentUpdate(BaseModel):
    agents: Dict[str, bool]


@router.get("/")
async def list_agents(
    current_user: Dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    tenant = await db.get(Tenant, UUID(current_user["tenant_id"]))
    if tenant is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workspace not found")
    return public_agents(tenant.context)


@router.put("/")
async def update_agents(
    request: AgentUpdate,
    current_user: Dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    tenant = await db.get(Tenant, UUID(current_user["tenant_id"]))
    if tenant is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workspace not found")

    known = {agent["id"] for agent in AGENTS}
    unknown = set(request.agents) - known
    if unknown:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unknown agent.",
        )

    flags = enabled_map(tenant.context)
    for agent_id, enabled in request.agents.items():
        flags[agent_id] = bool(enabled)

    context = dict(tenant.context or {})
    context["agents"] = flags
    tenant.context = context
    await db.commit()
    await db.refresh(tenant)
    return public_agents(tenant.context)
