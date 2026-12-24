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
from src.billing.plans import plan_value, resolve_plan
from src.billing.usage_limits import message_limits_for_tenant
from src.config.settings import settings
from src.database.connection import get_db
from src.database.models import (
    AICommandMessage,
    AICommandSession,
    Conversation,
    FeatureRequest,
    Message,
    Tenant,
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


OPENWA_MSG_INR = 0.00  # Free launch period
CUSTOM_OPENWA_FIRST_MSG_INR = 0.40
CUSTOM_OPENWA_REPEAT_MSG_INR = 0.25
CUSTOM_OPENWA_LEGACY_MSG_INR = 0.30
CUSTOM_PRICING_V2_START_DATE = "2026-12-24"
INTERNAL_GATEWAY_MSG_INR = 0.05
INTERNAL_SERVER_MSG_INR = 0.05
AI_RUN_INR = 0.00
CUSTOM_AI_RUN_INR = 0.30
META_UTILITY_INR = 0.1150
META_MARKETING_INR = 0.8631
USD_INR_RATE = 85.0


def _to_usd(inr: float) -> float:
    return round(inr / USD_INR_RATE, 4)


def get_pricing_model(tenant: Tenant | None = None) -> dict:
    custom = bool(tenant and (tenant.context or {}).get("billing_mode") == "custom")
    message_rate = float((tenant.context or {}).get("custom_first_message_rate_inr", CUSTOM_OPENWA_FIRST_MSG_INR)) if custom else OPENWA_MSG_INR
    repeat_rate = float((tenant.context or {}).get("custom_repeat_message_rate_inr", CUSTOM_OPENWA_REPEAT_MSG_INR)) if custom else 0.0
    ai_rate = float((tenant.context or {}).get("custom_ai_run_rate_inr", CUSTOM_AI_RUN_INR)) if custom else AI_RUN_INR
    model = {
        "provider": "IntraFlow WhatsApp + AI",
        "billing_basis": "Custom legacy usage contract" if custom else "Free launch period with transparent allowances",
        "is_custom": custom,
        "plan_label": str((tenant.context or {}).get("custom_plan_label") or "Custom") if custom else None,
        "openwa_per_msg_inr": message_rate,
        "openwa_per_msg_usd": _to_usd(message_rate),
        "openwa_repeat_msg_inr": repeat_rate,
        "openwa_repeat_msg_usd": _to_usd(repeat_rate),
        "ai_run_inr": ai_rate,
        "ai_run_usd": _to_usd(ai_rate),
        "meta_utility_inr": META_UTILITY_INR,
        "meta_utility_usd": _to_usd(META_UTILITY_INR),
        "meta_marketing_inr": META_MARKETING_INR,
        "meta_marketing_usd": _to_usd(META_MARKETING_INR),
        "usd_inr_rate": USD_INR_RATE,
        "meta_pricing_url": "https://developers.facebook.com/docs/whatsapp/pricing",
        "plans": [
            {
                "id": "starter",
                "label": "Starter",
                "monthly_inr": 0,
                "included_messages": 50,
                "additional_messages": 100,
                "hard_message_limit": 150,
                "max_workflows": 2,
            },
            {
                "id": "professional",
                "label": "Professional",
                "monthly_inr": 0,
                "included_messages": 50,
                "additional_messages": 100,
                "hard_message_limit": 150,
                "max_workflows": None,
            },
        ],
        "openwa_capabilities": [
            "Runs directly on your paired WhatsApp number (text, images, PDFs/documents, polls, group messages) with zero Meta Cloud API per-message fees.",
            "Uses flexible local variable templates and full 2-way AI workflows — no Meta template approval delays and no 24-hour session lock.",
            "AI Workflows & Replies (LangGraph + Parent Guard + MCP tools) can be enabled on any chat or group.",
        ],
    }
    return model


async def build_tenant_pricing_report(
    db: AsyncSession,
    tenant_id: UUID,
    days: int = 30,
) -> dict:
    """Compute day-by-day and per-group/message OpenWA + AI usage pricing in INR & USD."""
    safe_days = max(1, min(int(days or 30), 90))
    since = datetime.utcnow() - timedelta(days=safe_days - 1)
    since_day = since.replace(hour=0, minute=0, second=0, microsecond=0)
    tenant = await db.get(Tenant, tenant_id)
    custom_billing = bool(tenant and (tenant.context or {}).get("billing_mode") == "custom")
    billing_context = dict((tenant.context if tenant else None) or {})
    first_message_rate = float(billing_context.get("custom_first_message_rate_inr", CUSTOM_OPENWA_FIRST_MSG_INR))
    repeat_message_rate = float(billing_context.get("custom_repeat_message_rate_inr", CUSTOM_OPENWA_REPEAT_MSG_INR))
    ai_rate = float(billing_context.get("custom_ai_run_rate_inr", CUSTOM_AI_RUN_INR)) if custom_billing else AI_RUN_INR

    msg_rows = (
        await db.execute(
            select(
                Message.created_at,
                Message.direction,
                Message.extra_metadata,
                User.name,
                User.whatsapp_id,
                Conversation.id,
                Conversation.session_id,
                Conversation.extra_metadata,
            )
            .join(Conversation, Conversation.id == Message.conversation_id)
            .join(User, User.id == Conversation.user_id)
            .where(Message.tenant_id == tenant_id, Message.created_at >= since_day)
            .order_by(Message.created_at.desc())
        )
    ).all()

    exec_rows = (
        await db.execute(
            select(
                WorkflowExecution.started_at,
                WorkflowExecution.context,
                Conversation.session_id,
                Conversation.extra_metadata,
            )
            .outerjoin(Conversation, Conversation.id == WorkflowExecution.conversation_id)
            .where(WorkflowExecution.tenant_id == tenant_id, WorkflowExecution.started_at >= since_day)
        )
    ).all()

    ai_by_day: dict[str, int] = {}
    for started_at, execution_context, session_id, metadata in exec_rows:
        meta = metadata if isinstance(metadata, dict) else {}
        context = execution_context if isinstance(execution_context, dict) else {}
        if (
            session_id in {"workflow-test", "simulator"}
            or meta.get("test_mode")
            or context.get("from") in {"workflow-test", "simulator", "test"}
        ):
            continue
        if started_at:
            d = started_at.date().isoformat()
            ai_by_day[d] = ai_by_day.get(d, 0) + 1

    days_map: dict[str, dict] = {}
    all_targets: set[str] = set()

    for created_at, direction, meta, contact_name, wa_id, conv_id, session_id, conversation_meta in msg_rows:
        if not created_at:
            continue
        test_meta = conversation_meta if isinstance(conversation_meta, dict) else {}
        if session_id in {"workflow-test", "simulator"} or test_meta.get("test_mode"):
            continue
        day_str = created_at.date().isoformat()
        target = (contact_name or wa_id or "WhatsApp Target").strip()
        target_key = str(conv_id)
        all_targets.add(target_key)

        m_meta = meta if isinstance(meta, dict) else {}
        ev_type = str(m_meta.get("event_type") or ("inbound_reply" if direction == "inbound" else "direct_chat")).strip()

        day_bucket = days_map.setdefault(
            day_str,
            {
                "date": day_str,
                "total_messages": 0,
                "outbound_messages": 0,
                "inbound_messages": 0,
                "targets": set(),
                "outbound_targets": set(),
                "openwa_inr": 0.0,
                "groups": {},
            },
        )
        day_bucket["total_messages"] += 1
        if direction == "inbound":
            day_bucket["inbound_messages"] += 1
        else:
            day_bucket["outbound_messages"] += 1
            if custom_billing:
                if day_str < CUSTOM_PRICING_V2_START_DATE:
                    message_rate = CUSTOM_OPENWA_LEGACY_MSG_INR
                elif target_key in day_bucket["outbound_targets"]:
                    message_rate = repeat_message_rate
                else:
                    message_rate = first_message_rate
                    day_bucket["outbound_targets"].add(target_key)
                day_bucket["openwa_inr"] += message_rate
            else:
                message_rate = 0.0
        day_bucket["targets"].add(target_key)

        g_key = (target, wa_id or "", ev_type, direction or "outbound")
        g_bucket = day_bucket["groups"].setdefault(
            g_key,
            {
                "target": target,
                "whatsapp_id": (wa_id or "").split("#")[0],
                "event_type": ev_type,
                "direction": direction or "outbound",
                "count": 0,
                "total_inr": 0.0,
            },
        )
        g_bucket["count"] += 1
        g_bucket["total_inr"] += message_rate if direction != "inbound" else 0.0

    for d_str, ai_cnt in ai_by_day.items():
        if d_str not in days_map:
            days_map[d_str] = {
                "date": d_str,
                "total_messages": 0,
                "outbound_messages": 0,
                "inbound_messages": 0,
                "targets": set(),
                "outbound_targets": set(),
                "openwa_inr": 0.0,
                "groups": {},
            }

    daily: list[dict] = []
    tot_msgs = 0
    tot_out = 0
    tot_in = 0
    tot_ai = 0
    sum_openwa_inr = 0.0

    for d_str in sorted(days_map.keys(), reverse=True):
        b = days_map[d_str]
        ai_runs = ai_by_day.get(d_str, 0)
        openwa_inr = round(b["openwa_inr"], 2)
        ai_inr = round(ai_runs * ai_rate, 2)
        total_inr = round(openwa_inr + ai_inr, 2)
        meta_inr = round(b["outbound_messages"] * META_MARKETING_INR, 2)
        savings_inr = round(max(0.0, meta_inr - openwa_inr), 2)
        internal_cost_inr = round(b["outbound_messages"] * (INTERNAL_GATEWAY_MSG_INR + INTERNAL_SERVER_MSG_INR), 2)

        breakdown = []
        for g in sorted(b["groups"].values(), key=lambda x: (-x["count"], x["target"])):
            billable = g["count"] if g["direction"] != "inbound" else 0
            g_inr = round(float(g.pop("total_inr", 0.0)) if billable else 0.0, 2)
            g_meta_inr = round(billable * META_MARKETING_INR, 2)
            breakdown.append(
                {
                    **g,
                    "total_inr": g_inr,
                    "total_usd": _to_usd(g_inr),
                    "meta_equivalent_inr": g_meta_inr,
                    "meta_equivalent_usd": _to_usd(g_meta_inr),
                }
            )

        tot_msgs += b["total_messages"]
        tot_out += b["outbound_messages"]
        tot_in += b["inbound_messages"]
        tot_ai += ai_runs
        sum_openwa_inr += openwa_inr

        daily.append(
            {
                "date": d_str,
                "total_messages": b["total_messages"],
                "outbound_messages": b["outbound_messages"],
                "inbound_messages": b["inbound_messages"],
                "distinct_targets": len(b["targets"]),
                "ai_workflow_runs": ai_runs,
                "openwa_inr": openwa_inr,
                "openwa_usd": _to_usd(openwa_inr),
                "ai_inr": ai_inr,
                "ai_usd": _to_usd(ai_inr),
                "total_inr": total_inr,
                "total_usd": _to_usd(total_inr),
                "meta_equivalent_inr": meta_inr,
                "meta_equivalent_usd": _to_usd(meta_inr),
                "savings_inr": savings_inr,
                "savings_usd": _to_usd(savings_inr),
                "internal_cost_inr": internal_cost_inr,
                "net_margin_inr": round(total_inr - internal_cost_inr, 2),
                "breakdown": breakdown,
            }
        )

    sum_openwa_inr = round(sum_openwa_inr, 2)
    sum_ai_inr = round(tot_ai * ai_rate, 2)
    sum_total_inr = round(sum_openwa_inr + sum_ai_inr, 2)
    sum_meta_inr = round(tot_out * META_MARKETING_INR, 2)
    sum_savings_inr = round(max(0.0, sum_meta_inr - sum_openwa_inr), 2)
    plan_id = plan_value(tenant.plan) if tenant else "starter"
    if plan_id == "business":
        plan_id = "professional"
    try:
        plan = resolve_plan(plan_id)
    except ValueError:
        plan = resolve_plan("starter")
    limits = message_limits_for_tenant(tenant) if tenant else {
        "included_messages_per_month": plan["included_messages_per_month"],
        "additional_messages_per_month": plan["additional_messages_per_month"],
        "max_messages_per_month": plan["max_messages_per_month"],
    }
    included_messages = limits["included_messages_per_month"]
    hard_limit = limits["max_messages_per_month"]
    billable_units = tot_out
    overage_units = max(0, billable_units - included_messages) if included_messages is not None else 0
    overage_inr = 0.0 if custom_billing else round(overage_units * OPENWA_MSG_INR, 2)
    monthly_inr = plan["monthly_inr"]
    estimated_invoice_inr = (
        sum_total_inr
        if custom_billing
        else round(monthly_inr + overage_inr, 2)
        if monthly_inr is not None
        else None
    )

    return {
        "days": safe_days,
        "summary": {
            "total_messages": tot_msgs,
            "outbound_messages": tot_out,
            "inbound_messages": tot_in,
            "distinct_targets": len(all_targets),
            "ai_workflow_runs": tot_ai,
            "openwa_inr": sum_openwa_inr,
            "openwa_usd": _to_usd(sum_openwa_inr),
            "ai_inr": sum_ai_inr,
            "ai_usd": _to_usd(sum_ai_inr),
            "total_inr": sum_total_inr,
            "total_usd": _to_usd(sum_total_inr),
            "meta_equivalent_inr": sum_meta_inr,
            "meta_equivalent_usd": _to_usd(sum_meta_inr),
            "savings_inr": sum_savings_inr,
            "savings_usd": _to_usd(sum_savings_inr),
            "monthly_inr": monthly_inr,
            "monthly_usd": _to_usd(monthly_inr) if monthly_inr is not None else None,
            "included_messages": included_messages,
            "additional_messages": limits["additional_messages_per_month"],
            "hard_message_limit": hard_limit,
            "billable_units": billable_units,
            "overage_units": overage_units,
            "overage_inr": overage_inr,
            "overage_usd": _to_usd(overage_inr),
            "estimated_invoice_inr": estimated_invoice_inr,
            "estimated_invoice_usd": _to_usd(estimated_invoice_inr) if estimated_invoice_inr is not None else None,
            "allowance_remaining": max(0, included_messages - billable_units) if included_messages is not None else None,
            "monthly_messages_remaining": max(0, hard_limit - billable_units) if hard_limit is not None else None,
            "message_limit_reached": hard_limit is not None and billable_units >= hard_limit,
        },
        "daily": daily,
    }


@router.get("/pricing")
async def workspace_pricing_usage(
    days: int = 30,
    current_user: Dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Usage-based OpenWA + AI Workflow pricing breakdown for the current tenant (INR & USD)."""
    tenant_id = UUID(current_user["tenant_id"])
    report = await build_tenant_pricing_report(db, tenant_id, days=days)
    tenant = await db.get(Tenant, tenant_id)
    plan_name = plan_value(tenant.plan) if tenant else "starter"
    if plan_name == "business":
        plan_name = "professional"
    limits = message_limits_for_tenant(tenant) if tenant else {
        "included_messages_per_month": 50,
        "additional_messages_per_month": 100,
        "max_messages_per_month": 150,
    }
    return {
        "pricing_model": get_pricing_model(tenant),
        "current_plan": "custom" if tenant and (tenant.context or {}).get("billing_mode") == "custom" else tenant.plan.value if tenant and tenant.plan else "free",
        "included_messages": limits["included_messages_per_month"],
        "additional_messages": limits["additional_messages_per_month"],
        "hard_message_limit": limits["max_messages_per_month"],
        "max_workflows": tenant.max_workflows if tenant else 0,
        "plan_changes": list((tenant.context or {}).get("plan_changes") or [])[-10:] if tenant else [],
        **report,
    }


async def build_client_dispatch_summary(db: AsyncSession, tenant_id: UUID) -> dict:
    """Aggregate today's (IST) and 24h outbound WhatsApp dispatch stats + recent logs for a tenant."""
    now_utc = datetime.utcnow()
    ist_now = now_utc + timedelta(hours=5, minutes=30)
    ist_midnight_utc = (ist_now.replace(hour=0, minute=0, second=0, microsecond=0)) - timedelta(hours=5, minutes=30)
    since_24h = now_utc - timedelta(hours=24)

    rows_24h = (
        await db.execute(
            select(Message, Conversation, User)
            .join(Conversation, Message.conversation_id == Conversation.id)
            .join(User, Conversation.user_id == User.id)
            .where(
                Message.tenant_id == tenant_id,
                Message.direction == "outbound",
                Message.created_at >= min(ist_midnight_utc, since_24h),
            )
            .order_by(Message.created_at.desc())
        )
    ).all()

    by_event: dict[str, dict] = {}
    totals = {
        "total_today": 0,
        "sent_or_queued_today": 0,
        "queued_intraflow_today": 0,
        "skipped_or_failed_today": 0,
        "total_24h": 0,
    }
    recent: list[dict] = []

    for msg, conv, user in rows_24h:
        meta = msg.extra_metadata if isinstance(msg.extra_metadata, dict) else {}
        event_type = str(meta.get("event_type") or meta.get("source") or msg.message_type or "message")
        msg_status = str(meta.get("status") or "sent").lower()
        is_today = msg.created_at >= ist_midnight_utc
        if msg.created_at >= since_24h:
            totals["total_24h"] += 1

        if is_today:
            totals["total_today"] += 1
            bucket = by_event.setdefault(
                event_type,
                {
                    "event_type": event_type,
                    "sent_or_queued": 0,
                    "queued_intraflow": 0,
                    "skipped_or_failed": 0,
                    "total": 0,
                },
            )
            bucket["total"] += 1
            if msg_status in {"sent", "queued", "delivered", "read"}:
                bucket["sent_or_queued"] += 1
                totals["sent_or_queued_today"] += 1
            elif msg_status == "queued_intraflow":
                bucket["queued_intraflow"] += 1
                totals["queued_intraflow_today"] += 1
            else:
                bucket["skipped_or_failed"] += 1
                totals["skipped_or_failed_today"] += 1

        if len(recent) < 50:
            note = str(meta.get("openwa_note") or meta.get("error") or meta.get("reason") or "").strip()
            if not note and msg_status not in {"sent", "queued", "delivered", "read"}:
                if msg_status == "queued_intraflow" and meta.get("group_link") and not meta.get("group_jid"):
                    note = "WhatsApp number not in group yet (auto-join disabled)"
                elif msg_status == "queued_intraflow":
                    note = "Queued in IntraFlow only — OpenWA session did not deliver"
                elif msg_status == "skipped":
                    note = "Skipped (no active WhatsApp group or rule disabled)"
                else:
                    note = "Delivery failed"
            recent.append(
                {
                    "id": str(msg.id),
                    "created_at": msg.created_at.isoformat() if msg.created_at else None,
                    "event_type": event_type,
                    "status": msg_status,
                    "tag": str(meta.get("tag") or ""),
                    "group_name": str(meta.get("group_name") or ""),
                    "customer_name": user.name or "",
                    "customer_phone": user.phone_number or user.whatsapp_id or "",
                    "has_image": bool(meta.get("has_image")),
                    "can_retry": bool((msg.content or "").strip()) and msg_status not in {"sent", "queued", "delivered", "read"},
                    "note": note,
                }
            )

    sessions = (
        await db.execute(select(WhatsAppSession).where(WhatsAppSession.tenant_id == tenant_id))
    ).scalars().all()

    return {
        "date_ist": ist_now.date().isoformat(),
        "totals": totals,
        "by_event_type": sorted(by_event.values(), key=lambda x: (-x["total"], x["event_type"])),
        "recent": recent,
        "whatsapp_sessions": [
            {
                "session_id": s.session_id,
                "status": s.status,
                "phone_number": s.phone_number or "",
            }
            for s in sessions
        ],
    }


@router.get("/delivery-report")
async def workspace_delivery_report(
    current_user: Dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Outbound WhatsApp delivery report (KPIs, event breakdown, recent dispatches) for current tenant."""
    tenant_id = UUID(current_user["tenant_id"])
    return await build_client_dispatch_summary(db, tenant_id)


@router.post("/delivery-report/{message_id}/retry")
async def retry_delivery_message(
    message_id: UUID,
    current_user: Dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Retry sending a failed / queued_intraflow outbound text message via OpenWA."""
    from src.services.openwa_client import OpenWAClient

    tenant_id = UUID(current_user["tenant_id"])
    row = (
        await db.execute(
            select(Message, Conversation, User)
            .join(Conversation, Message.conversation_id == Conversation.id)
            .join(User, Conversation.user_id == User.id)
            .where(Message.id == message_id, Message.tenant_id == tenant_id, Message.direction == "outbound")
        )
    ).first()
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Message not found.")
    msg, conv, user = row
    meta = dict(msg.extra_metadata) if isinstance(msg.extra_metadata, dict) else {}

    session = (
        await db.execute(
            select(WhatsAppSession)
            .where(WhatsAppSession.tenant_id == tenant_id, WhatsAppSession.status == "connected")
            .limit(1)
        )
    ).scalars().first()
    if not session:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No connected WhatsApp session.")

    client = OpenWAClient()
    target_to = str(meta.get("group_jid") or "").strip()
    session_not_started = False
    if not target_to and (meta.get("group_link") or meta.get("group_name")):
        resolved = await client.resolve_joined_group_by_invite(
            session.session_id,
            invite_link=str(meta.get("group_link") or ""),
            group_name=str(meta.get("group_name") or ""),
        )
        if resolved and resolved.get("id"):
            target_to = str(resolved["id"])
            meta["group_jid"] = target_to
        elif resolved and resolved.get("error") == "session_not_started":
            session_not_started = True
    phone_fallback = user.phone_number or user.whatsapp_id or ""
    if not target_to and phone_fallback and "chat.whatsapp.com" not in phone_fallback:
        target_to = phone_fallback

    if session_not_started and not target_to:
        meta["openwa_note"] = "group: WhatsApp session is disconnected / not started"
        msg.extra_metadata = meta
        flag_modified(msg, "extra_metadata")
        await db.commit()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="WhatsApp session is disconnected / not started in OpenWA. Please start or reconnect the session.",
        )

    if not target_to or "chat.whatsapp.com" in target_to:
        meta["openwa_note"] = "group: session not in group (auto-join disabled)"
        msg.extra_metadata = meta
        flag_modified(msg, "extra_metadata")
        await db.commit()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="WhatsApp number is not in this group yet. Add our number to the group and retry.",
        )

    if target_to.endswith("@g.us"):
        g_info = await client.get_group_info(session.session_id, target_to)
        if g_info and g_info.get("isReadOnly") is True:
            meta["status"] = "failed"
            meta["openwa_note"] = "group: admin-only group and our WhatsApp number is not an admin"
            msg.extra_metadata = meta
            flag_modified(msg, "extra_metadata")
            await db.commit()
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Group is admin-only and our WhatsApp number is not an admin. Make our number an admin and retry.",
            )

    text_body = (msg.content or "").strip()
    if not text_body:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Image-only dispatch cannot be retried from IntraFlow; resend from Inventory Manager.",
        )

    try:
        await client.send_text_message(session.session_id, target_to, text_body)
    except Exception as exc:
        meta["status"] = "failed"
        meta["error"] = str(exc)
        msg.extra_metadata = meta
        flag_modified(msg, "extra_metadata")
        await db.commit()
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=f"OpenWA send failed: {exc}")

    meta["status"] = "queued"
    meta["retried_at"] = datetime.utcnow().isoformat()
    meta.pop("openwa_note", None)
    meta.pop("error", None)
    msg.extra_metadata = meta
    flag_modified(msg, "extra_metadata")
    await db.commit()
    return {"ok": True, "status": "queued", "target": target_to}
