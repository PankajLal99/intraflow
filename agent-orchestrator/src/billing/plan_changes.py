from datetime import datetime
import uuid

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm.attributes import flag_modified

from src.billing.plans import apply_plan, plan_label, plan_value, resolve_plan
from src.database.models import Tenant, Workflow
from src.services.plan_notifications import send_plan_change_notification


def _plan_snapshot(plan_id: str) -> dict:
    spec = resolve_plan(plan_id)
    return {
        "plan": spec["id"],
        "plan_label": spec["label"],
        "monthly_inr": spec["monthly_inr"],
        "max_workflows": spec["max_workflows"],
        "included_messages_per_month": spec["included_messages_per_month"],
        "additional_messages_per_month": spec["additional_messages_per_month"],
        "max_messages_per_month": spec["max_messages_per_month"],
    }


async def change_tenant_plan(
    db: AsyncSession,
    tenant: Tenant,
    requested_plan: str,
    actor: str,
) -> dict:
    try:
        target = resolve_plan(requested_plan)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Choose Starter, Professional, or Enterprise.",
        )

    old_id = plan_value(tenant.plan)
    if old_id == "business":
        old_id = "professional"
    before = _plan_snapshot(old_id) if old_id != "free" else {
        "plan": "free",
        "plan_label": "Free",
        "monthly_inr": 0,
        "max_workflows": tenant.max_workflows,
        "max_messages_per_month": tenant.max_messages_per_month,
    }
    after = _plan_snapshot(target["id"])

    workflow_count = int(
        (
            await db.execute(
                select(func.count()).select_from(Workflow).where(Workflow.tenant_id == tenant.id)
            )
        ).scalar_one()
    )
    if after["max_workflows"] is not None and workflow_count > after["max_workflows"]:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                f"This workspace has {workflow_count} workflows, but {after['plan_label']} allows "
                f"{after['max_workflows']}. Delete or archive workflows before downgrading."
            ),
        )

    apply_plan(tenant, target["id"])
    history = list((tenant.context or {}).get("plan_changes") or [])
    event = {
        "id": str(uuid.uuid4()),
        "actor": actor,
        "created_at": datetime.utcnow().isoformat() + "Z",
        "before": before,
        "after": after,
        "workflow_count": workflow_count,
        "monthly_delta_inr": (
            after["monthly_inr"] - before["monthly_inr"]
            if after["monthly_inr"] is not None and before["monthly_inr"] is not None
            else None
        ),
        "notification": {"status": "pending"},
    }
    context = dict(tenant.context or {})
    history.append(event)
    context["plan_changes"] = history[-20:]
    tenant.context = context
    flag_modified(tenant, "context")
    await db.commit()
    await db.refresh(tenant)

    event["notification"] = await send_plan_change_notification(tenant, event)
    context = dict(tenant.context or {})
    persisted = list(context.get("plan_changes") or [])
    if persisted:
        persisted[-1]["notification"] = event["notification"]
        context["plan_changes"] = persisted
        tenant.context = context
        flag_modified(tenant, "context")
        await db.commit()
    return event
