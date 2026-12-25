"""
Workflow API routes
"""

import logging
from pathlib import Path
from typing import List, Optional, Dict, Any
from uuid import UUID
from fastapi import APIRouter, HTTPException, status, Depends
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.database.connection import get_db
from src.database.models import Tenant, Workflow, WorkflowExecution, WorkflowStatus
from src.services.workflow_service import WorkflowService
from src.auth.jwt import get_current_user
from src.api.conversation_routes import record_exchange

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/workflows", tags=["workflows"])


async def _remember(db, current_user, workflow_name: str, message: str, result: Dict[str, Any]) -> None:
    try:
        await record_exchange(
            db,
            UUID(current_user["tenant_id"]),
            workflow_name,
            message,
            result.get("reply") or "",
            bool(result.get("blocked")),
        )
    except Exception:
        logger.exception("Could not store the test conversation")


class AiDraftRequest(BaseModel):
    """Plain-language request for a workflow graph."""
    prompt: str


class ConditionRuleRequest(BaseModel):
    yes_condition: str
    no_condition: str
    yes_label: str = ""
    no_label: str = ""
    condition_mode: str = "ai_prompt"
    sample_message: str = ""


def _condition_data(request: ConditionRuleRequest) -> Dict[str, Any]:
    return {
        "yes_condition": request.yes_condition,
        "no_condition": request.no_condition,
        "condition": request.yes_condition,
        "yes_label": request.yes_label,
        "no_label": request.no_label,
        "condition_mode": request.condition_mode,
    }


@router.post("/conditions/preview")
async def preview_condition_rules(
    request: ConditionRuleRequest,
    current_user: Dict = Depends(get_current_user),
):
    """Evaluate the same Yes/No rules the workflow runner will use."""
    if not request.sample_message.strip():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Enter a sample customer message.")
    from src.workflow.runner import _evaluate_condition_async

    branch, method = await _evaluate_condition_async(
        _condition_data(request),
        request.sample_message.strip(),
    )
    matched_rule = ""
    if branch == "yes":
        matched_rule = request.yes_condition
    elif branch == "no":
        matched_rule = request.no_condition
    return {
        "branch": branch,
        "method": method,
        "matched_rule": matched_rule,
    }


@router.post("/conditions/clarify")
async def clarify_condition_rules(
    request: ConditionRuleRequest,
    current_user: Dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Rewrite plain-English Yes/No rules into concise, testable instructions."""
    import json
    import httpx
    from src.config.settings import settings

    if not settings.OPENROUTER_API_KEY:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="AI rule correction is not configured.")
    workspace = await _workspace_context(db, current_user)
    prompt = (
        "You improve workflow condition rules. Keep the user's intent, make Yes and No mutually clear, "
        "and do not silently merge them. The result will be evaluated against a customer message. "
        "Return JSON only with keys yes_condition, no_condition, yes_label, no_label.\n"
        f"Workspace: {json.dumps(workspace, ensure_ascii=False)}\n"
        f"Current Yes rule: {request.yes_condition}\n"
        f"Current No rule: {request.no_condition}\n"
        f"Current Yes label: {request.yes_label}\n"
        f"Current No label: {request.no_label}\n"
        f"Optional sample message: {request.sample_message or '(none)'}"
    )
    try:
        async with httpx.AsyncClient(timeout=20.0) as client:
            response = await client.post(
                f"{settings.OPENROUTER_BASE_URL.rstrip('/')}/chat/completions",
                headers={
                    "Authorization": f"Bearer {settings.OPENROUTER_API_KEY}",
                    "HTTP-Referer": "http://localhost:3000",
                    "X-Title": "IntraFlow Workflow Builder",
                },
                json={
                    "model": settings.LLM_MODEL or "openai/gpt-4o-mini",
                    "temperature": 0,
                    "max_tokens": 240,
                    "response_format": {"type": "json_object"},
                    "messages": [
                        {"role": "system", "content": prompt},
                        {"role": "user", "content": "Clarify and rewrite these two branch rules."},
                    ],
                },
            )
            response.raise_for_status()
            content = response.json()["choices"][0]["message"]["content"]
            result = json.loads(content)
    except (httpx.HTTPError, KeyError, ValueError, json.JSONDecodeError) as exc:
        logger.warning("Condition clarification failed: %s", type(exc).__name__)
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail="AI could not clarify those rules. Try a shorter example.")
    return {
        "yes_condition": str(result.get("yes_condition") or request.yes_condition).strip(),
        "no_condition": str(result.get("no_condition") or request.no_condition).strip(),
        "yes_label": str(result.get("yes_label") or request.yes_label or "Yes").strip(),
        "no_label": str(result.get("no_label") or request.no_label or "No").strip(),
        "condition_mode": "ai_prompt",
    }


@router.post("/ai-draft")
async def ai_draft_workflow(
    request: AiDraftRequest,
    current_user: Dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Draft a workflow graph from a description. Does not save it."""
    if not request.prompt or len(request.prompt.strip()) < 8:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Describe the workflow in a sentence or two.",
        )
    try:
        from src.workflow.ai import draft_workflow
        return await draft_workflow(request.prompt, business=await _workspace_context(db, current_user))
    except RuntimeError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc))


@router.get("/guide")
async def workflow_guide(current_user: Dict = Depends(get_current_user)):
    """The rules an agent must follow when it builds a workflow."""
    guide_path = Path(__file__).resolve().parents[1] / "workflow" / "ai_guide.txt"
    return {"guide": guide_path.read_text()}


@router.get("/features")
async def workflow_features(current_user: Dict = Depends(get_current_user)):
    """What the app can run, so an agent can build and test workflows."""
    from src.workflow.runner import FEATURES
    return FEATURES


class WorkflowTestRequest(BaseModel):
    """Sample WhatsApp message, plus an optional unsaved graph and multi-turn state."""
    message: str
    definition: Optional[Dict[str, Any]] = None
    start_node_id: Optional[str] = None
    session_state: Optional[Dict[str, Any]] = None


@router.post("/test")
async def test_unsaved_workflow(
    request: WorkflowTestRequest,
    current_user: Dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Run a graph that has not been saved yet."""
    if not request.definition:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Include the workflow graph.")
    result = await run_guarded_test(
        request.message,
        request.definition,
        business=await _workspace_context(db, current_user),
        start_node_id=request.start_node_id,
        session_state=request.session_state,
    )
    await _remember(db, current_user, "Unsaved workflow", request.message, result)
    return result


async def _workspace_context(db: AsyncSession, current_user: Dict) -> Dict[str, Any]:
    tenant = await db.get(Tenant, UUID(current_user["tenant_id"]))
    if tenant is None or not tenant.context:
        return {}
    return dict(tenant.context)


async def run_guarded_test(
    message: str,
    definition: Dict[str, Any],
    name: str = "",
    description: str = "",
    business: Optional[Dict[str, Any]] = None,
    start_node_id: Optional[str] = None,
    session_state: Optional[Dict[str, Any]] = None,
):
    from src.agents.parent_agent import review_flow
    from src.workflow.runner import run_workflow_async
    if not message or len(message.strip()) < 2:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Type a sample WhatsApp message.")
    review = await review_flow(message.strip(), definition, name, description, business=business or None)
    if not review.allow:
        return {
            "message": message.strip(),
            "reply": review.message,
            "blocked": True,
            "reason": review.reason,
            "trace": [],
            "paused": bool(start_node_id),
            "next_node_id": start_node_id,
            "session_state": session_state or {},
            "parent": {"allow": False, "reason": review.reason},
        }
    try:
        result = await run_workflow_async(
            definition,
            message.strip(),
            business=business or None,
            start_node_id=start_node_id,
            session_state=session_state,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc))
    result["blocked"] = False
    result["parent"] = {"allow": True, "reason": review.reason}
    return result


class WorkflowCreate(BaseModel):
    """Workflow creation request"""
    name: str
    description: Optional[str] = None
    definition: Dict[str, Any]


class WorkflowUpdate(BaseModel):
    """Workflow update request"""
    name: Optional[str] = None
    description: Optional[str] = None
    definition: Optional[Dict[str, Any]] = None
    status: Optional[str] = None


class WorkflowResponse(BaseModel):
    """Workflow response model"""
    id: str
    tenant_id: str
    name: str
    description: Optional[str]
    definition: Dict[str, Any]
    version: int
    status: str
    is_default: bool
    created_at: str
    updated_at: str


@router.post("/", response_model=WorkflowResponse, status_code=status.HTTP_201_CREATED)
async def create_workflow(
    request: WorkflowCreate,
    current_user: Dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """
    Create a new workflow for the authenticated tenant
    """
    try:
        tenant = await db.get(Tenant, UUID(current_user["tenant_id"]))
        if tenant is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workspace not found")
        if tenant.max_workflows is not None:
            existing = int((await db.execute(
                select(func.count()).select_from(Workflow).where(Workflow.tenant_id == tenant.id)
            )).scalar_one())
            if existing >= tenant.max_workflows:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail=f"Your plan allows {tenant.max_workflows} workflows.",
                )

        workflow_service = WorkflowService()
        
        workflow = await workflow_service.create_workflow(
                session=db,
                tenant_id=UUID(current_user["tenant_id"]),
                name=request.name,
                description=request.description,
                definition=request.definition,
                created_by=UUID(current_user["user_id"])
        )
        
        return WorkflowResponse(
                id=str(workflow.id),
                tenant_id=str(workflow.tenant_id),
                name=workflow.name,
                description=workflow.description,
                definition=workflow.definition,
                version=workflow.version,
                status=workflow.status.value,
                is_default=workflow.is_default,
                created_at=workflow.created_at.isoformat(),
                updated_at=workflow.updated_at.isoformat()
        )
        
    except HTTPException:
        raise
    except ValueError as e:
        raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=str(e)
        )
    except Exception as e:
        logger.error(f"Error creating workflow: {str(e)}", exc_info=True)
        raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Failed to create workflow"
        )


@router.get("/", response_model=List[WorkflowResponse])
async def list_workflows(
    status_filter: Optional[str] = None,
    limit: int = 100,
    offset: int = 0,
    current_user: Dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """
    List workflows for the authenticated tenant
    """
    try:
        workflow_service = WorkflowService()
        
        workflow_status = None
        if status_filter:
                try:
                    workflow_status = WorkflowStatus[status_filter.upper()]
                except KeyError:
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail=f"Invalid status: {status_filter}"
                    )
        
        workflows = await workflow_service.list_workflows(
                session=db,
                tenant_id=UUID(current_user["tenant_id"]),
                status=workflow_status,
                limit=limit,
                offset=offset
        )
        
        return [
                WorkflowResponse(
                    id=str(w.id),
                    tenant_id=str(w.tenant_id),
                    name=w.name,
                    description=w.description,
                    definition=w.definition,
                    version=w.version,
                    status=w.status.value,
                    is_default=w.is_default,
                    created_at=w.created_at.isoformat(),
                    updated_at=w.updated_at.isoformat()
                )
                for w in workflows
        ]
        
    except HTTPException:
        raise
    except ValueError as e:
        raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=str(e)
        )
    except Exception as e:
        logger.error(f"Error listing workflows: {str(e)}", exc_info=True)
        raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Failed to list workflows"
        )


@router.get("/executions")
async def list_workflow_executions(
    limit: int = 30,
    current_user: Dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """List recent workflow executions across the tenant."""
    tenant_id = UUID(current_user["tenant_id"])
    stmt = (
        select(WorkflowExecution, Workflow.name)
        .join(Workflow, Workflow.id == WorkflowExecution.workflow_id)
        .where(WorkflowExecution.tenant_id == tenant_id)
        .order_by(WorkflowExecution.started_at.desc())
        .limit(min(limit, 100))
    )
    rows = (await db.execute(stmt)).all()
    return [
        {
            "id": str(ex.id),
            "workflow_id": str(ex.workflow_id),
            "workflow_name": wf_name,
            "conversation_id": str(ex.conversation_id) if ex.conversation_id else None,
            "status": ex.status,
            "message": (ex.context or {}).get("message") or "",
            "reply": (ex.context or {}).get("reply") or "",
            "from": (ex.context or {}).get("from") or "test",
            "trace": ex.execution_log or [],
            "error_message": ex.error_message,
            "started_at": ex.started_at.isoformat() if ex.started_at else None,
            "completed_at": ex.completed_at.isoformat() if ex.completed_at else None,
        }
        for ex, wf_name in rows
    ]


@router.get("/{workflow_id}", response_model=WorkflowResponse)
async def get_workflow(
    workflow_id: str,
    current_user: Dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """
    Get a specific workflow by ID
    """
    try:
        workflow_service = WorkflowService()
        
        workflow = await workflow_service.get_workflow(
                session=db,
                workflow_id=UUID(workflow_id),
                tenant_id=UUID(current_user["tenant_id"])
        )
        
        if not workflow:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Workflow not found"
                )
        
        return WorkflowResponse(
                id=str(workflow.id),
                tenant_id=str(workflow.tenant_id),
                name=workflow.name,
                description=workflow.description,
                definition=workflow.definition,
                version=workflow.version,
                status=workflow.status.value,
                is_default=workflow.is_default,
                created_at=workflow.created_at.isoformat(),
                updated_at=workflow.updated_at.isoformat()
        )
        
    except HTTPException:
        raise
    except ValueError as e:
        raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=str(e)
        )
    except Exception as e:
        logger.error(f"Error getting workflow: {str(e)}", exc_info=True)
        raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Failed to get workflow"
        )


@router.post("/{workflow_id}/test")
async def test_workflow(
    workflow_id: str,
    request: WorkflowTestRequest,
    current_user: Dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Run a saved workflow against a sample WhatsApp message."""
    workflow = await WorkflowService().get_workflow(
        session=db,
        workflow_id=UUID(workflow_id),
        tenant_id=UUID(current_user["tenant_id"]),
    )
    if not workflow:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workflow not found")
    definition = request.definition or workflow.definition
    result = await run_guarded_test(
        request.message,
        definition,
        workflow.name,
        workflow.description or "",
        business=await _workspace_context(db, current_user),
        start_node_id=request.start_node_id,
        session_state=request.session_state,
    )
    await _remember(db, current_user, workflow.name, request.message, result)
    try:
        from datetime import datetime
        execution = WorkflowExecution(
            tenant_id=UUID(current_user["tenant_id"]),
            workflow_id=workflow.id,
            context={"message": request.message, "reply": result.get("reply") or "", "from": "workflow-test"},
            execution_log=result.get("trace") or [],
            status="blocked" if result.get("blocked") else "completed",
            completed_at=datetime.utcnow(),
        )
        db.add(execution)
        await db.commit()
        await db.refresh(execution)
        result["execution_id"] = str(execution.id)
    except Exception:
        logger.exception("Could not store workflow execution record")
    result["workflow_id"] = str(workflow.id)
    result["name"] = workflow.name
    return result


@router.put("/{workflow_id}", response_model=WorkflowResponse)
async def update_workflow(
    workflow_id: str,
    request: WorkflowUpdate,
    current_user: Dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """
    Update a workflow
    """
    try:
        workflow_service = WorkflowService()
        
        workflow_status = None
        if request.status:
                try:
                    workflow_status = WorkflowStatus[request.status.upper()]
                except KeyError:
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail=f"Invalid status: {request.status}"
                    )
        
        workflow = await workflow_service.update_workflow(
                session=db,
                workflow_id=UUID(workflow_id),
                tenant_id=UUID(current_user["tenant_id"]),
                name=request.name,
                description=request.description,
                definition=request.definition,
                status=workflow_status
        )
        
        if not workflow:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Workflow not found"
                )
        
        return WorkflowResponse(
                id=str(workflow.id),
                tenant_id=str(workflow.tenant_id),
                name=workflow.name,
                description=workflow.description,
                definition=workflow.definition,
                version=workflow.version,
                status=workflow.status.value,
                is_default=workflow.is_default,
                created_at=workflow.created_at.isoformat(),
                updated_at=workflow.updated_at.isoformat()
        )
        
    except HTTPException:
        raise
    except ValueError as e:
        raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=str(e)
        )
    except Exception as e:
        logger.error(f"Error updating workflow: {str(e)}", exc_info=True)
        raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Failed to update workflow"
        )


@router.delete("/{workflow_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_workflow(
    workflow_id: str,
    current_user: Dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """
    Delete a workflow
    """
    try:
        workflow_service = WorkflowService()
        
        deleted = await workflow_service.delete_workflow(
                session=db,
                workflow_id=UUID(workflow_id),
                tenant_id=UUID(current_user["tenant_id"])
        )
        
        if not deleted:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Workflow not found"
                )
        
        return None
        
    except HTTPException:
        raise
    except ValueError as e:
        raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=str(e)
        )
    except Exception as e:
        logger.error(f"Error deleting workflow: {str(e)}", exc_info=True)
        raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Failed to delete workflow"
        )
