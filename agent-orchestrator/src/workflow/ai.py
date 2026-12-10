"""Turn a plain-language request into an IntraFlow workflow graph."""

import json
import logging
from pathlib import Path

import httpx

from src.agents.parent_agent import business_prompt
from src.agents.scope_guard import evaluate_system_scope
from src.config.settings import settings

logger = logging.getLogger(__name__)

GUIDE = (Path(__file__).with_name("ai_guide.txt")).read_text()
ALLOWED_TYPES = {"trigger", "message", "menu", "template", "condition", "action", "agent", "api", "mcp_tool"}
PRESERVED_DATA_KEYS = (
    "condition_mode",
    "agent_type",
    "api_id",
    "api_url",
    "api_key",
    "tool_name",
    "arguments",
    "template_name",
    "template_language",
    "template_params",
    "options",
    "wait_for_reply",
)


def normalize_draft(payload: dict) -> dict:
    """Keep the graph shape and all executable node properties the runner understands."""
    inner = payload.get("definition") if isinstance(payload.get("definition"), dict) else {}
    raw_nodes = payload.get("nodes") or inner.get("nodes") or []
    if not isinstance(raw_nodes, list) or not raw_nodes:
        raise ValueError("The draft has no steps.")

    nodes = []
    for index, node in enumerate(raw_nodes):
        if not isinstance(node, dict):
            continue
        node_type = str(node.get("type") or "").lower()
        if node_type not in ALLOWED_TYPES:
            raise ValueError(f"Unknown step type: {node_type or 'blank'}")
        data = node.get("data") if isinstance(node.get("data"), dict) else {}
        node_data = {
            "label": str(data.get("label") or node_type),
            "message": str(data.get("message") or ""),
            "condition": str(data.get("condition") or ""),
            "action": str(data.get("action") or ""),
        }
        for extra_key in PRESERVED_DATA_KEYS:
            if extra_key in data and data[extra_key] is not None:
                node_data[extra_key] = data[extra_key]
        nodes.append({
            "id": str(node.get("id") or f"step-{index + 1}"),
            "type": node_type,
            "data": node_data,
        })

    if not any(node["type"] == "trigger" for node in nodes):
        raise ValueError("The draft needs one trigger step.")

    known = {node["id"] for node in nodes}
    edges = []
    raw_edges = payload.get("edges") or inner.get("edges") or []
    for edge in raw_edges:
        if not isinstance(edge, dict):
            continue
        source = str(edge.get("source") or "")
        target = str(edge.get("target") or "")
        if source in known and target in known and source != target:
            edges.append({"source": source, "target": target})

    if not edges and len(nodes) > 1:
        edges = [
            {"source": nodes[index]["id"], "target": nodes[index + 1]["id"]}
            for index in range(len(nodes) - 1)
        ]

    return {
        "name": str(payload.get("name") or "AI workflow")[:255],
        "description": str(payload.get("description") or "")[:500],
        "definition": {"nodes": nodes, "edges": edges, "variables": {}},
    }


async def draft_workflow(prompt: str, business: dict | None = None) -> dict:
    """Ask the configured model for a workflow graph."""
    scope_dec = evaluate_system_scope(prompt, business=business, mode="workspace")
    if not scope_dec.allow:
        raise ValueError(scope_dec.reply)
    api_key = settings.OPENROUTER_API_KEY or settings.OPENAI_API_KEY
    if not api_key:
        raise RuntimeError(
            "Add OPENROUTER_API_KEY to agent-orchestrator/.env and restart the API."
        )

    base_url = settings.OPENROUTER_BASE_URL if settings.OPENROUTER_API_KEY else "https://api.openai.com/v1"
    chosen_model = str((business or {}).get("builder_model") or "").strip() or settings.LLM_MODEL or "openai/gpt-4o-mini"
    body: dict = {
        "model": chosen_model,
        "temperature": 0.3,
        "max_tokens": 3500,
        "response_format": {"type": "json_object"},
        "messages": [
            {"role": "system", "content": GUIDE + ("\n" + business_prompt(business) if business else "")},
            {"role": "user", "content": prompt.strip()},
        ],
    }
    async with httpx.AsyncClient(timeout=60) as client:
        response = await client.post(
            f"{base_url.rstrip('/')}/chat/completions",
            headers={
                "Authorization": f"Bearer {api_key}",
                "HTTP-Referer": "http://localhost:3000",
                "X-Title": "IntraFlow",
            },
            json=body,
        )

    if response.status_code >= 400:
        detail = ""
        try:
            detail = response.json().get("error", {}).get("message", "")
        except Exception:
            detail = response.text[:300]
        logger.error("Workflow draft failed: %s", detail[:500])
        raise RuntimeError(
            f"The model could not draft a workflow ({detail or f'HTTP {response.status_code}'}). "
            "Check your API key and LLM_MODEL in agent-orchestrator/.env."
        )

    content = (response.json()["choices"][0]["message"].get("content") or "").strip()
    if content.startswith("```"):
        content = content.strip("`")
        if content.lower().startswith("json"):
            content = content[4:].strip()
    try:
        payload = json.loads(content)
    except json.JSONDecodeError as exc:
        raise RuntimeError("The model did not return a workflow graph.") from exc
    return normalize_draft(payload)
