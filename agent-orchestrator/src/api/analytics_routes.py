"""Workspace counts for the analytics page."""

from typing import Dict
from uuid import UUID

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.auth.jwt import get_current_user
from src.database.connection import get_db
from src.database.models import Conversation, Message, Workflow

router = APIRouter(prefix="/analytics", tags=["analytics"])


@router.get("/")
async def workspace_analytics(
    current_user: Dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    tenant_id = UUID(current_user["tenant_id"])

    workflow_rows = await db.execute(
        select(Workflow.status, func.count())
        .where(Workflow.tenant_id == tenant_id)
        .group_by(Workflow.status)
    )
    workflows = {"total": 0, "draft": 0, "active": 0, "paused": 0}
    for status, count in workflow_rows.all():
        key = status.value if hasattr(status, "value") else str(status)
        workflows[key] = count
        workflows["total"] += count

    conversations = list((await db.execute(
        select(Conversation).where(Conversation.tenant_id == tenant_id)
    )).scalars().all())
    steered = 0
    by_name: dict[str, int] = {}
    for conversation in conversations:
        meta = conversation.extra_metadata or {}
        if meta.get("blocked"):
            steered += 1
        name = meta.get("workflow") or "No workflow"
        by_name[name] = by_name.get(name, 0) + 1

    message_rows = await db.execute(
        select(Message.direction, func.count())
        .where(Message.tenant_id == tenant_id)
        .group_by(Message.direction)
    )
    messages = {"inbound": 0, "outbound": 0}
    for direction, count in message_rows.all():
        if direction in messages:
            messages[direction] = count

    return {
        "workflows": workflows,
        "conversations": {
            "total": len(conversations),
            "steered": steered,
            "completed": len(conversations) - steered,
        },
        "messages": messages,
        "by_workflow": [
            {"name": name, "count": count}
            for name, count in sorted(by_name.items(), key=lambda item: item[1], reverse=True)
        ],
    }
