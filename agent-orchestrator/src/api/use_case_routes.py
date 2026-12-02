"""Apply a use-case pack to the signed-in workspace."""

import logging
from typing import Dict
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.auth.jwt import get_current_user
from src.context.use_cases import context_from_pack, get_use_case, list_use_cases
from src.database.connection import get_db
from src.database.models import Tenant, Workflow, WorkflowStatus

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/use-cases", tags=["use-cases"])


class ApplyUseCase(BaseModel):
    use_case: str
    add_samples: bool = True


def public_context(raw: dict | None) -> dict:
    context = raw or {}
    return {
        "use_case": context.get("use_case") or None,
        "use_case_name": context.get("use_case_name") or None,
        "business_description": context.get("business_description") or "",
        "tone": context.get("tone") or "",
        "steer": context.get("steer") or "",
        "allowed_topics": context.get("allowed_topics") or [],
        "blocked_topics": context.get("blocked_topics") or [],
    }


@router.get("/")
async def catalog(current_user: Dict = Depends(get_current_user)):
    """Use cases a new workspace can start from."""
    return list_use_cases()


@router.get("/current")
async def current(
    current_user: Dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    tenant = await db.get(Tenant, UUID(current_user["tenant_id"]))
    if tenant is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workspace not found")
    return public_context(tenant.context)


@router.post("/apply")
async def apply_use_case(
    request: ApplyUseCase,
    current_user: Dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Save the business context and copy that pack's sample workflows as drafts."""
    pack = get_use_case(request.use_case)
    if pack is None:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Unknown use case.")

    tenant = await db.get(Tenant, UUID(current_user["tenant_id"]))
    if tenant is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workspace not found")

    previous_agents = (tenant.context or {}).get("agents")
    tenant.context = context_from_pack(pack)
    if isinstance(previous_agents, dict):
        tenant.context = {**tenant.context, "agents": previous_agents}
    added: list[str] = []

    if request.add_samples:
        count_result = await db.execute(
            select(func.count()).select_from(Workflow).where(Workflow.tenant_id == tenant.id)
        )
        existing_count = int(count_result.scalar_one())
        name_result = await db.execute(select(Workflow.name).where(Workflow.tenant_id == tenant.id))
        existing_names = {row[0] for row in name_result.all()}
        if tenant.max_workflows is None:
            room = len(pack["workflows"])
        else:
            room = max(0, tenant.max_workflows - existing_count)
        user_id = UUID(current_user["user_id"])

        for sample in pack["workflows"]:
            if sample["name"] in existing_names or room <= 0:
                continue
            db.add(Workflow(
                tenant_id=tenant.id,
                name=sample["name"],
                description=sample["description"],
                definition=sample["definition"],
                status=WorkflowStatus.DRAFT,
                is_default=False,
                created_by=user_id,
            ))
            added.append(sample["name"])
            existing_names.add(sample["name"])
            room -= 1

    await db.commit()
    await db.refresh(tenant)
    logger.info("Workspace %s set to use case %s", tenant.id, pack["id"])
    payload = public_context(tenant.context)
    payload["workflows_added"] = added
    return payload
