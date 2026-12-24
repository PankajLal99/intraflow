from datetime import datetime
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.billing.plans import resolve_plan, plan_value
from src.database.models import Conversation, Message, Tenant


def message_limits_for_tenant(tenant: Tenant) -> dict:
    context = dict(tenant.context or {})
    if context.get("billing_mode") == "custom":
        included = int(context.get("custom_included_messages") or tenant.max_messages_per_month or 0)
        additional = int(context.get("custom_additional_messages") or 0)
        return {
            "included_messages_per_month": included,
            "additional_messages_per_month": additional,
            "max_messages_per_month": included + additional,
        }
    plan_name = plan_value(tenant.plan)
    if plan_name == "business":
        plan_name = "professional"
    try:
        plan = resolve_plan(plan_name)
    except ValueError:
        return {
            "included_messages_per_month": tenant.max_messages_per_month,
            "additional_messages_per_month": 0,
            "max_messages_per_month": tenant.max_messages_per_month,
        }
    override = (tenant.context or {}).get("message_limits") or {}
    included = override.get("included_messages_per_month")
    additional = override.get("additional_messages_per_month")
    included = plan["included_messages_per_month"] if included is None else max(0, int(included))
    additional = plan["additional_messages_per_month"] if additional is None else max(0, int(additional))
    return {
        "included_messages_per_month": included,
        "additional_messages_per_month": additional,
        "max_messages_per_month": included + additional if included is not None and additional is not None else None,
    }


async def monthly_live_outbound_count(db: AsyncSession, tenant_id: UUID) -> int:
    month_start = datetime.utcnow().replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    rows = (
        await db.execute(
            select(Message.direction, Conversation.session_id, Conversation.extra_metadata)
            .join(Conversation, Conversation.id == Message.conversation_id)
            .where(Message.tenant_id == tenant_id, Message.created_at >= month_start)
        )
    ).all()
    count = 0
    for direction, session_id, metadata in rows:
        meta = metadata if isinstance(metadata, dict) else {}
        if direction == "outbound" and session_id not in {"workflow-test", "simulator"} and not meta.get("test_mode"):
            count += 1
    return count


async def require_monthly_message_capacity(db: AsyncSession, tenant_id: UUID) -> None:
    tenant = await db.get(Tenant, tenant_id)
    if tenant is None:
        return
    hard_limit = message_limits_for_tenant(tenant)["max_messages_per_month"]
    if hard_limit is None:
        return
    used = await monthly_live_outbound_count(db, tenant_id)
    if used >= hard_limit:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Monthly live WhatsApp limit reached ({hard_limit} messages). Test messages are not counted.",
        )
