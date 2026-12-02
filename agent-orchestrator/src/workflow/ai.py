"""Turn a plain-language request into an IntraFlow workflow graph."""

import json
import logging
from pathlib import Path

import httpx

from src.agents.parent_agent import business_prompt
from src.config.settings import settings

logger = logging.getLogger(__name__)

GUIDE = (Path(__file__).with_name("ai_guide.txt")).read_text()
ALLOWED_TYPES = {"trigger", "message", "condition", "action", "agent", "api"}


def normalize_draft(payload: dict) -> dict:
    """Keep only the graph shape the builder understands."""
    raw_nodes = payload.get("nodes") or []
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
        nodes.append({
            "id": str(node.get("id") or f"step-{index + 1}"),
            "type": node_type,
            "data": {
                "label": str(data.get("label") or node_type),
                "message": str(data.get("message") or ""),
                "condition": str(data.get("condition") or ""),
                "action": str(data.get("action") or ""),
            },
        })

    if not any(node["type"] == "trigger" for node in nodes):
        raise ValueError("The draft needs one trigger step.")

    known = {node["id"] for node in nodes}
    edges = []
    for edge in payload.get("edges") or []:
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
    api_key = settings.OPENROUTER_API_KEY or settings.OPENAI_API_KEY
    if not api_key:
        raise RuntimeError(
            "Add OPENROUTER_API_KEY to agent-orchestrator/.env and restart the API."
        )

    base_url = settings.OPENROUTER_BASE_URL if settings.OPENROUTER_API_KEY else "https://api.openai.com/v1"
    body: dict = {
        "model": settings.LLM_MODEL or "openai/gpt-4o-mini",
        "temperature": 0.3,
        "max_tokens": 1500,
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

    content = response.json()["choices"][0]["message"]["content"]
    try:
        payload = json.loads(content)
    except json.JSONDecodeError as exc:
        raise RuntimeError("The model did not return a workflow graph.") from exc
    return normalize_draft(payload)
