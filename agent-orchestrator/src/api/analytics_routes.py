"""Workspace counts for the analytics page."""

from datetime import datetime, timedelta
from typing import Dict
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm.attributes import flag_modified

from src.auth.jwt import get_current_user
from src.config.settings import settings
from src.database.connection import get_db
from src.database.models import (
    AICommandMessage,
    AICommandSession,
    Conversation,
    FeatureRequest,
    Message,
    User,
    WhatsAppSession,
    Workflow,
    WorkflowExecution,
    WorkflowStatus,
)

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
    flagged_unresolved = 0
    by_name: dict[str, int] = {}
    blocked_reasons: dict[str, int] = {}
    for conversation in conversations:
        meta = conversation.extra_metadata or {}
        if meta.get("blocked"):
            steered += 1
            reason_key = str(meta.get("reason") or "off_context")
            blocked_reasons[reason_key] = blocked_reasons.get(reason_key, 0) + 1
        elif meta.get("flagged") and str(meta.get("flag_reason") or "").startswith("monitored:"):
            reason_key = str(meta.get("flag_reason"))
            blocked_reasons[reason_key] = blocked_reasons.get(reason_key, 0) + 1
        if (meta.get("blocked") or meta.get("flagged")) and not meta.get("flagged_resolved"):
            flagged_unresolved += 1
        name = meta.get("workflow") or "No workflow"
        by_name[name] = by_name.get(name, 0) + 1

    ai_sessions_count = int(
        (
            await db.execute(
                select(func.count(AICommandSession.id)).where(AICommandSession.tenant_id == tenant_id)
            )
        ).scalar_one()
    )
    ai_msgs = list(
        (
            await db.execute(
                select(AICommandMessage).where(
                    AICommandMessage.tenant_id == tenant_id,
                    AICommandMessage.role == "assistant",
                )
            )
        ).scalars().all()
    )
    tests_passed = 0
    tests_total = 0
    for am in ai_msgs:
        if am.intent == "out_of_scope":
            blocked_reasons["off_scope_workspace"] = blocked_reasons.get("off_scope_workspace", 0) + 1
        rep = (am.payload or {}).get("test_report") or {}
        tests_passed += int(rep.get("passed") or 0)
        tests_total += int(rep.get("total") or 0)

    fr_rows = await db.execute(
        select(FeatureRequest.status, func.count())
        .where(FeatureRequest.tenant_id == tenant_id)
        .group_by(FeatureRequest.status)
    )
    fr_counts: dict[str, int] = {"total": 0, "pending": 0, "planned": 0, "implemented": 0, "dismissed": 0}
    for st_val, cnt in fr_rows.all():
        k = str(st_val or "pending").lower()
        fr_counts[k] = fr_counts.get(k, 0) + int(cnt)
        fr_counts["total"] += int(cnt)

    exec_all = list(
        (
            await db.execute(
                select(WorkflowExecution).where(WorkflowExecution.tenant_id == tenant_id)
            )
        ).scalars().all()
    )
    exec_summary = {
        "total": len(exec_all),
        "completed": 0,
        "paused": 0,
        "blocked": 0,
        "failed": 0,
        "templates_dispatched": 0,
        "avg_duration_ms": 0,
    }
    durations: list[int] = []
    for ex in exec_all:
        st = str(ex.status or "completed").lower()
        if st == "blocked":
            exec_summary["blocked"] += 1
        elif st in {"failed", "error"}:
            exec_summary["failed"] += 1
        elif ex.current_node_id:
            exec_summary["paused"] += 1
        else:
            exec_summary["completed"] += 1
        for step in ex.execution_log or []:
            if isinstance(step, dict) and (step.get("template_name") or step.get("type") == "template"):
                exec_summary["templates_dispatched"] += 1
        if ex.started_at and ex.completed_at:
            durations.append(max(1, int((ex.completed_at - ex.started_at).total_seconds() * 1000)))
    if durations:
        exec_summary["avg_duration_ms"] = int(sum(durations) / len(durations))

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
        "guardrails": {
            "total_blocked": sum(blocked_reasons.values()) if blocked_reasons else steered,
            "flagged_unresolved": flagged_unresolved,
            "by_reason": blocked_reasons,
        },
        "ai_workspace": {
            "sessions": ai_sessions_count,
            "commands": len(ai_msgs),
            "self_tests_passed": tests_passed,
            "self_tests_total": tests_total,
            "pass_rate_pct": round((tests_passed / tests_total) * 100, 1) if tests_total else 100.0,
            "feature_requests": fr_counts,
        },
        "executions_summary": exec_summary,
    }


@router.get("/live")
async def live_telemetry(
    current_user: Dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Real-time Grafana-style telemetry for active people, agents, and flow executions."""
    tenant_id = UUID(current_user["tenant_id"])
    now = datetime.utcnow()
    recent_window = now - timedelta(minutes=15)

    people_count = int(
        (
            await db.execute(
                select(func.count(func.distinct(Conversation.user_id))).where(
                    Conversation.tenant_id == tenant_id
                )
            )
        ).scalar_one()
    )
    active_people_recent = int(
        (
            await db.execute(
                select(func.count(func.distinct(Conversation.user_id))).where(
                    Conversation.tenant_id == tenant_id,
                    Conversation.started_at >= recent_window,
                )
            )
        ).scalar_one()
    )

    sessions = list(
        (
            await db.execute(
                select(WhatsAppSession).where(WhatsAppSession.tenant_id == tenant_id)
            )
        ).scalars().all()
    )

    active_workflows = list(
        (
            await db.execute(
                select(Workflow).where(
                    Workflow.tenant_id == tenant_id,
                    Workflow.status == WorkflowStatus.ACTIVE,
                )
            )
        ).scalars().all()
    )

    # Extract all agent nodes defined in active workflows
    agent_stats: dict[str, dict] = {
        "parent_agent": {"id": "parent_agent", "name": "Parent Agent Guardrails", "type": "guardrail", "status": "active", "runs": 0, "last_step": "Safety & Scope Check"},
        "product_search": {"id": "product_search", "name": "Product Search Agent", "type": "product_search", "status": "standby", "runs": 0, "last_step": ""},
        "order_management": {"id": "order_management", "name": "Order Management Agent", "type": "order_management", "status": "standby", "runs": 0, "last_step": ""},
        "customer_support": {"id": "customer_support", "name": "Customer Support Agent", "type": "customer_support", "status": "standby", "runs": 0, "last_step": ""},
        "lead_qualification": {"id": "lead_qualification", "name": "Lead Qualification Agent", "type": "lead_qualification", "status": "standby", "runs": 0, "last_step": ""},
    }
    for wf in active_workflows:
        for node in (wf.definition or {}).get("nodes") or []:
            if node.get("type") == "agent":
                atype = str((node.get("data") or {}).get("agent_type") or "general")
                if atype in agent_stats:
                    agent_stats[atype]["status"] = "active"

    exec_rows = (
        await db.execute(
            select(WorkflowExecution, Workflow.name)
            .join(Workflow, Workflow.id == WorkflowExecution.workflow_id)
            .where(WorkflowExecution.tenant_id == tenant_id)
            .order_by(WorkflowExecution.started_at.desc())
            .limit(20)
        )
    ).all()

    recent_runs = []
    for ex, wf_name in exec_rows:
        trace = ex.execution_log or []
        agent_stats["parent_agent"]["runs"] += 1
        for step in trace:
            atype = step.get("agent_type")
            if atype and atype in agent_stats:
                agent_stats[atype]["runs"] += 1
                agent_stats[atype]["status"] = "active"
                agent_stats[atype]["last_step"] = step.get("label") or ""
        duration_ms = None
        if ex.started_at and ex.completed_at:
            duration_ms = max(1, int((ex.completed_at - ex.started_at).total_seconds() * 1000))
        recent_runs.append({
            "id": str(ex.id),
            "workflow_id": str(ex.workflow_id),
            "workflow_name": wf_name,
            "status": ex.status,
            "from": (ex.context or {}).get("from") or "whatsapp",
            "message": (ex.context or {}).get("message") or "",
            "reply": (ex.context or {}).get("reply") or "",
            "trace": trace,
            "steps_count": len(trace),
            "duration_ms": duration_ms,
            "started_at": f"{ex.started_at.isoformat()}Z" if ex.started_at else None,
        })

    working_agents = sum(1 for a in agent_stats.values() if a["status"] == "active")

    return {
        "timestamp": f"{now.isoformat()}Z",
        "people_messaging": people_count,
        "active_people_15m": active_people_recent,
        "working_agents": working_agents,
        "total_agents": len(agent_stats),
        "active_workflows": len(active_workflows),
        "gateways": {
            "meta_configured": bool(settings.META_WHATSAPP_TOKEN and settings.META_WHATSAPP_PHONE_NUMBER_ID),
            "openwa_configured": bool(settings.OPENWA_API_KEY),
            "sessions": [
                {"session_id": s.session_id, "phone": s.phone_number or "", "status": s.status or "pending"}
                for s in sessions
            ],
        },
        "agents": list(agent_stats.values()),
        "recent_runs": recent_runs,
    }


class FlaggedResolveRequest(BaseModel):
    note: str = ""


@router.get("/flagged")
async def list_flagged_conversations(
    include_resolved: bool = False,
    limit: int = 30,
    current_user: Dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """List blocked, monitored-warning, or unmatched conversations for async AI/admin review."""
    tenant_id = UUID(current_user["tenant_id"])
    safe_limit = max(1, min(int(limit or 30), 100))
    rows = (
        await db.execute(
            select(Conversation, User)
            .outerjoin(User, User.id == Conversation.user_id)
            .where(Conversation.tenant_id == tenant_id)
            .order_by(Conversation.started_at.desc())
            .limit(250)
        )
    ).all()

    items = []
    for conv, contact in rows:
        meta = dict(conv.extra_metadata or {})
        is_flagged = bool(meta.get("blocked") or meta.get("flagged"))
        if not is_flagged:
            continue
        is_resolved = bool(meta.get("flagged_resolved"))
        if is_resolved and not include_resolved:
            continue

        msg_rows = list(
            (
                await db.execute(
                    select(Message)
                    .where(Message.conversation_id == conv.id)
                    .order_by(Message.created_at.desc())
                    .limit(4)
                )
            ).scalars().all()
        )
        recent_messages = [
            {
                "direction": m.direction,
                "content": m.content,
                "created_at": f"{m.created_at.isoformat()}Z" if m.created_at else None,
            }
            for m in reversed(msg_rows)
        ]
        items.append(
            {
                "conversation_id": str(conv.id),
                "contact_name": (contact.name if contact else None) or "WhatsApp Contact",
                "phone_number": (contact.phone_number if contact else None) or "",
                "workflow": meta.get("workflow") or "Unmatched / Orchestrator",
                "blocked": bool(meta.get("blocked")),
                "reason": str(meta.get("flag_reason") or meta.get("reason") or "unmatched_workflow"),
                "flagged_at": meta.get("flagged_at") or (f"{conv.started_at.isoformat()}Z" if conv.started_at else None),
                "resolved": is_resolved,
                "resolution_note": meta.get("resolution_note") or "",
                "tags": list(meta.get("tags") or []),
                "recent_messages": recent_messages,
            }
        )
        if len(items) >= safe_limit:
            break

    return {"count": len(items), "items": items}


@router.post("/flagged/{conversation_id}/resolve")
async def resolve_flagged_conversation(
    conversation_id: UUID,
    request: FlaggedResolveRequest,
    current_user: Dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Mark a flagged conversation as reviewed/resolved (optionally after updating a workflow via MCP)."""
    tenant_id = UUID(current_user["tenant_id"])
    conv = await db.get(Conversation, conversation_id)
    if conv is None or conv.tenant_id != tenant_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found")

    meta = dict(conv.extra_metadata or {})
    meta["flagged_resolved"] = True
    meta["resolved_at"] = datetime.utcnow().isoformat()
    meta["resolution_note"] = (request.note or "").strip()[:300]
    conv.extra_metadata = meta
    flag_modified(conv, "extra_metadata")
    await db.commit()
    return {
        "resolved": True,
        "conversation_id": str(conv.id),
        "resolution_note": meta["resolution_note"],
    }
