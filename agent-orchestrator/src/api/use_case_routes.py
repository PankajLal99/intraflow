"""Apply a use-case pack to the signed-in workspace."""

import logging
from typing import Dict, List, Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm.attributes import flag_modified

from src.auth.jwt import get_current_user, require_tenant_roles
from src.context.use_cases import context_from_pack, get_use_case, list_use_cases
from src.database.connection import get_db
from src.database.models import Tenant, WhatsAppSession, Workflow, WorkflowStatus

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/use-cases", tags=["use-cases"])


class ApplyUseCase(BaseModel):
    use_case: str
    add_samples: bool = True
    use_case_name: Optional[str] = None
    business_description: Optional[str] = None
    tone: Optional[str] = None
    steer: Optional[str] = None
    allowed_topics: Optional[List[str]] = None
    blocked_topics: Optional[List[str]] = None


class BusinessContextUpdate(BaseModel):
    use_case: Optional[str] = None
    use_case_name: Optional[str] = None
    business_description: Optional[str] = None
    tone: Optional[str] = None
    steer: Optional[str] = None
    allowed_topics: Optional[List[str]] = None
    blocked_topics: Optional[List[str]] = None
    parent_guard_mode: Optional[str] = None
    auto_reply_enabled: Optional[bool] = None
    auto_morning_stock_enabled: Optional[bool] = None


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
        "parent_guard_mode": context.get("parent_guard_mode") or "fast_hybrid",
        "auto_reply_enabled": bool(context.get("auto_reply_enabled", True)),
        "auto_morning_stock_enabled": bool(context.get("auto_morning_stock_enabled", True)),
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
    tenant = await db.get(Tenant, UUID(current_user["tenant_id"]))
    if tenant is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workspace not found")

    if request.use_case == "custom":
        ctx = dict(tenant.context or {})
        ctx["use_case"] = "custom"
        ctx["use_case_name"] = (request.use_case_name or "").strip() or f"{tenant.name} Custom AI"
        ctx["business_description"] = (
            (request.business_description or "").strip()
            or f"Custom WhatsApp automation workspace for {tenant.name}, configured via AI Builder (ChatGPT / Gemini MCP)."
        )
        ctx["tone"] = (request.tone or "").strip() or "Warm, clear, and helpful"
        ctx["steer"] = (
            (request.steer or "").strip()
            or f"I can help with {tenant.name} products, orders, and support."
        )
        if request.allowed_topics is not None:
            ctx["allowed_topics"] = [t.strip() for t in request.allowed_topics if t.strip()]
        if request.blocked_topics is not None:
            ctx["blocked_topics"] = [t.strip() for t in request.blocked_topics if t.strip()]
        tenant.context = ctx
        flag_modified(tenant, "context")
        await db.commit()
        await db.refresh(tenant)
        payload = public_context(tenant.context)
        payload["workflows_added"] = []
        return payload

    pack = get_use_case(request.use_case)
    if pack is None:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Unknown use case.")

    previous_ctx = dict(tenant.context or {})
    merged = {**previous_ctx, **context_from_pack(pack)}
    tenant.context = merged
    flag_modified(tenant, "context")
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


@router.put("/context")
async def update_business_context(
    request: BusinessContextUpdate,
    current_user: Dict = Depends(require_tenant_roles("owner", "admin")),
    db: AsyncSession = Depends(get_db),
):
    """Update the workspace's full business use case, description, tone, and Parent Guard guidelines."""
    tenant = await db.get(Tenant, UUID(current_user["tenant_id"]))
    if tenant is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workspace not found")

    ctx = dict(tenant.context or {})
    if request.use_case is not None and request.use_case.strip():
        ctx["use_case"] = request.use_case.strip()
    elif not ctx.get("use_case"):
        ctx["use_case"] = "custom"
    if request.use_case_name is not None:
        ctx["use_case_name"] = request.use_case_name.strip()
    if request.business_description is not None:
        ctx["business_description"] = request.business_description.strip()
    if request.tone is not None:
        ctx["tone"] = request.tone.strip()
    if request.steer is not None:
        ctx["steer"] = request.steer.strip()
    if request.allowed_topics is not None:
        ctx["allowed_topics"] = [t.strip() for t in request.allowed_topics if t.strip()]
    if request.blocked_topics is not None:
        ctx["blocked_topics"] = [t.strip() for t in request.blocked_topics if t.strip()]
    if request.parent_guard_mode is not None:
        mode = request.parent_guard_mode.strip().lower()
        if mode not in {"fast_hybrid", "strict_inline_llm", "monitor_only"}:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="parent_guard_mode must be fast_hybrid, strict_inline_llm, or monitor_only.",
            )
        ctx["parent_guard_mode"] = mode
    if request.auto_reply_enabled is not None:
        ctx["auto_reply_enabled"] = request.auto_reply_enabled
    if request.auto_morning_stock_enabled is not None:
        ctx["auto_morning_stock_enabled"] = request.auto_morning_stock_enabled

    tenant.context = ctx
    flag_modified(tenant, "context")
    await db.commit()
    await db.refresh(tenant)
    return public_context(tenant.context)


@router.get("/progress")
async def workspace_progress(
    current_user: Dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Return live onboarding and operational progress so AI MCPs can guide the user step-by-step."""
    tenant = await db.get(Tenant, UUID(current_user["tenant_id"]))
    if tenant is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workspace not found")

    ctx = dict(tenant.context or {})
    plan_val = tenant.plan.value if hasattr(tenant.plan, "value") else str(tenant.plan)
    plan_ready = bool(plan_val and plan_val != "free")
    context_ready = bool(ctx.get("use_case") and (ctx.get("business_description") or ctx.get("use_case_name")))

    sess_res = await db.execute(
        select(WhatsAppSession).where(WhatsAppSession.tenant_id == tenant.id)
    )
    sessions = sess_res.scalars().all()
    connected_sessions = [s for s in sessions if s.is_connected]

    wf_res = await db.execute(select(Workflow).where(Workflow.tenant_id == tenant.id))
    workflows = wf_res.scalars().all()
    active_workflows = [w for w in workflows if w.status == WorkflowStatus.ACTIVE]

    steps = [
        {"step": "1_plan", "done": plan_ready, "detail": f"Plan: {plan_val}"},
        {
            "step": "2_business_context",
            "done": context_ready,
            "detail": ctx.get("use_case_name") or ctx.get("use_case") or "Not configured yet",
        },
        {
            "step": "3_openwa_connected",
            "done": len(connected_sessions) > 0,
            "detail": f"{len(connected_sessions)} connected / {len(sessions)} total OpenWA session(s)",
        },
        {
            "step": "4_workflows_built",
            "done": len(workflows) > 0,
            "detail": f"{len(workflows)} workflow(s) ({len(active_workflows)} active)",
        },
        {
            "step": "5_workflow_live",
            "done": len(active_workflows) > 0,
            "detail": "At least one workflow active" if active_workflows else "No active workflow yet",
        },
    ]

    if not context_ready:
        next_step = "Configure business use case, description, tone, and Parent Guard guidelines via update_business_context."
    elif len(connected_sessions) == 0:
        next_step = "Pair your WhatsApp via OpenWA (create_openwa_session + get_openwa_qr, or Settings -> WhatsApp QR Pairing)."
    elif len(workflows) == 0:
        next_step = "Create your first OpenWA workflow via create_workflow, then test it with test_workflow or simulate_whatsapp."
    elif len(active_workflows) == 0:
        next_step = "Test your draft workflow with test_workflow, then activate it with set_workflow_status(status='active')."
    else:
        next_step = "Workspace is live! Audit flagged chats with get_flagged_conversations and monitor analytics."

    return {
        "workspace_name": tenant.name,
        "plan": plan_val,
        "mcp_keys_count": len(ctx.get("mcp_api_keys") or []),
        "steps": steps,
        "next_step": next_step,
        "context": public_context(ctx),
    }
