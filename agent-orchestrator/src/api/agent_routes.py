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


class BuildOnTheFlyRequest(BaseModel):
    goal: str
    activate: bool = True


@router.get("/skills")
async def get_agent_skills(
    current_user: Dict = Depends(get_current_user),
):
    """List structured knowledge skills available to OpenRouter agents."""
    from src.services.skill_loader import list_skills
    from src.services.meta_openapi_service import search_meta_openapi

    return {
        "skills": list_skills(),
        "meta_openapi_sample": search_meta_openapi("whatsapp", limit=5),
    }


@router.post("/build-on-the-fly", status_code=status.HTTP_201_CREATED)
async def build_workflow_on_the_fly(
    request: BuildOnTheFlyRequest,
    current_user: Dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Use OpenRouter + IntraFlow Skills + Client MCP tools + Meta OpenAPI to build a workflow on the fly."""
    import json
    import httpx
    from src.config.settings import settings
    from src.database.models import WorkflowStatus
    from src.services.skill_loader import list_skills, load_all_skills_text
    from src.services.meta_openapi_service import search_meta_openapi
    from src.services.workflow_service import WorkflowService

    if not request.goal or not request.goal.strip():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Goal is required.")

    tenant_id = UUID(current_user["tenant_id"])
    tenant = await db.get(Tenant, tenant_id)
    if tenant is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workspace not found")

    ctx = dict(tenant.context or {})
    mcp_tools: list = []
    mcp_cfg = dict(ctx.get("client_mcp") or {})
    if mcp_cfg.get("url") and mcp_cfg.get("secret"):
        try:
            from src.services.client_mcp_service import ClientMCPClient, mint_client_mcp_jwt
            tok = mint_client_mcp_jwt(
                secret=mcp_cfg["secret"],
                tenant_id=str(mcp_cfg.get("tenant_id") or "default"),
                issuer=str(mcp_cfg.get("issuer") or "intraflow"),
                audience=str(mcp_cfg.get("audience") or "inventory-manager-mcp"),
                subject="on-the-fly-builder",
                store_id=mcp_cfg.get("store_id"),
                permissions=list(mcp_cfg.get("default_permissions") or ["products", "cart"]),
            )
            discovered = await ClientMCPClient(mcp_cfg["url"], tok, timeout=8.0).list_tools()
            mcp_tools = [{"name": t.get("name"), "description": t.get("description", "")[:120]} for t in discovered]
        except Exception:
            mcp_tools = []

    skills_text = load_all_skills_text(max_chars=5000)
    openapi_refs = search_meta_openapi(request.goal, limit=5)

    wf_name = f"AI Built: {request.goal.strip()[:48]}"
    wf_desc = request.goal.strip()
    definition = {
        "nodes": [
            {"id": "n1", "type": "trigger", "data": {"label": "Incoming WhatsApp"}},
            {"id": "n2", "type": "condition", "data": {"label": "Needs MCP/API data?", "condition": "price, stock, product, order, bill, cart", "condition_mode": "keywords"}},
            {"id": "n3", "type": "mcp_tool" if mcp_tools else "agent", "data": {"label": mcp_tools[0]["name"] if mcp_tools else "AI Specialist", "tool_name": mcp_tools[0]["name"] if mcp_tools else None, "agent_type": "product_search"}},
            {"id": "n4", "type": "agent", "data": {"label": "AI Assistant", "agent_type": "general", "message": request.goal.strip()}},
        ],
        "edges": [
            {"source": "n1", "target": "n2"},
            {"source": "n2", "target": "n3"},
            {"source": "n2", "target": "n4"},
        ],
        "variables": {},
    }

    api_key = settings.OPENROUTER_API_KEY or settings.OPENAI_API_KEY
    used_llm = False
    if api_key:
        base_url = settings.OPENROUTER_BASE_URL if settings.OPENROUTER_API_KEY else "https://api.openai.com/v1"
        try:
            async with httpx.AsyncClient(timeout=20.0) as client:
                resp = await client.post(
                    f"{base_url.rstrip('/')}/chat/completions",
                    headers={
                        "Authorization": f"Bearer {api_key}",
                        "HTTP-Referer": "https://intraflow.in",
                        "X-Title": "IntraFlow Agentic Builder",
                    },
                    json={
                        "model": str(ctx.get("builder_model") or "").strip() or settings.LLM_MODEL or "openai/gpt-4o-mini",
                        "temperature": 0.2,
                        "response_format": {"type": "json_object"},
                        "messages": [
                            {
                                "role": "system",
                                "content": (
                                    "You are IntraFlow's On-the-Fly Workflow Builder. "
                                    "Return JSON: {\"name\": string, \"description\": string, \"definition\": {\"nodes\": [...], \"edges\": [...], \"variables\": {}}}.\n"
                                    f"Skills:\n{skills_text}\n\n"
                                    f"Available Client MCP Tools: {json.dumps(mcp_tools)}\n"
                                    f"Meta OpenAPI Refs: {json.dumps(openapi_refs)}\n"
                                    f"Workspace Context: {json.dumps({'name': tenant.name, 'shop_address': ctx.get('shop_address'), 'categories': ctx.get('categories')})}"
                                ),
                            },
                            {"role": "user", "content": f"Build an executable WhatsApp workflow for: {request.goal}"},
                        ],
                    },
                )
            if resp.status_code < 400:
                parsed = json.loads(resp.json()["choices"][0]["message"]["content"])
                if isinstance(parsed.get("definition"), dict) and parsed["definition"].get("nodes"):
                    wf_name = str(parsed.get("name") or wf_name)[:120]
                    wf_desc = str(parsed.get("description") or wf_desc)[:400]
                    definition = parsed["definition"]
                    used_llm = True
        except Exception:
            pass

    wf_svc = WorkflowService()
    try:
        wf_svc.validate_definition(definition)
    except Exception:
        definition = {
            "nodes": [
                {"id": "n1", "type": "trigger", "data": {"label": "Incoming WhatsApp"}},
                {"id": "n2", "type": "agent", "data": {"label": "AI Assistant", "agent_type": "general", "message": request.goal.strip()}},
            ],
            "edges": [{"source": "n1", "target": "n2"}],
            "variables": {},
        }
    wf = await wf_svc.create_workflow(
        session=db,
        tenant_id=tenant_id,
        name=wf_name,
        description=wf_desc,
        definition=definition,
        created_by=UUID(current_user["user_id"]) if current_user.get("user_id") else None,
    )
    if request.activate:
        wf.status = WorkflowStatus.ACTIVE
        await db.commit()
        await db.refresh(wf)
    return {
        "workflow": {
            "id": str(wf.id),
            "name": wf.name,
            "description": wf.description,
            "status": wf.status.value if hasattr(wf.status, "value") else str(wf.status),
            "definition": wf.definition,
        },
        "used_openrouter": used_llm,
        "skills_used": [s["name"] for s in list_skills()],
        "mcp_tools_discovered": [t["name"] for t in mcp_tools],
        "meta_openapi_refs": openapi_refs,
    }


class ClientMCPCallRequest(BaseModel):
    tool_name: str
    arguments: dict = {}


def _mint_operator_client_mcp_token(mcp_cfg: dict, subject: str = "operator-mcp-bridge") -> str:
    from src.services.client_mcp_service import mint_client_mcp_jwt

    perms = list(dict.fromkeys([*(mcp_cfg.get("default_permissions") or ["products", "cart"]), "admin_waba"]))
    return mint_client_mcp_jwt(
        secret=mcp_cfg["secret"],
        tenant_id=str(mcp_cfg.get("tenant_id") or "inventory-manager"),
        issuer=str(mcp_cfg.get("issuer") or "intraflow"),
        audience=str(mcp_cfg.get("audience") or "inventory-manager-mcp"),
        subject=subject,
        is_customer=True,
        customer_id="operator-admin",
        customer_name="Workspace Operator",
        store_id=mcp_cfg.get("store_id") or 1,
        permissions=perms,
    )


@router.get("/client-mcp/tools")
async def list_workspace_client_mcp_tools(
    current_user: Dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Discover all tools exposed by this workspace's connected Client MCP (e.g. inventory-manager-mcp)."""
    from src.services.client_mcp_service import ClientMCPClient

    tenant = await db.get(Tenant, UUID(current_user["tenant_id"]))
    if tenant is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workspace not found")
    mcp_cfg = dict((tenant.context or {}).get("client_mcp") or {})
    if not mcp_cfg.get("url") or not mcp_cfg.get("secret"):
        return {"configured": False, "tools": []}
    tok = _mint_operator_client_mcp_token(mcp_cfg, subject=f"user:{current_user['user_id']}")
    tools = await ClientMCPClient(mcp_cfg["url"], tok, timeout=15.0).list_tools()
    return {"configured": True, "server_name": mcp_cfg.get("name") or "client-mcp", "url": mcp_cfg["url"], "tools": tools}


@router.post("/client-mcp/call")
async def call_workspace_client_mcp_tool(
    request: ClientMCPCallRequest,
    current_user: Dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Invoke a tool on this workspace's connected Client MCP (e.g. inventory-manager-mcp) with operator WABA scope."""
    from src.services.client_mcp_service import ClientMCPClient

    tenant = await db.get(Tenant, UUID(current_user["tenant_id"]))
    if tenant is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workspace not found")
    mcp_cfg = dict((tenant.context or {}).get("client_mcp") or {})
    if not mcp_cfg.get("url") or not mcp_cfg.get("secret"):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No client_mcp configured on this workspace.")
    tok = _mint_operator_client_mcp_token(mcp_cfg, subject=f"user:{current_user['user_id']}")
    try:
        result = await ClientMCPClient(mcp_cfg["url"], tok, timeout=25.0).call_tool(
            request.tool_name,
            request.arguments or {},
        )
        return {"ok": True, "tool_name": request.tool_name, "result": result}
    except Exception as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
