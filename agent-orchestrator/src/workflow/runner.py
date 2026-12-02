"""Run a builder graph against a sample WhatsApp message."""

import re
from typing import Any, Dict, List, Optional

ORDERS = {
    "ORD-1001": "Order ORD-1001 is packed and leaves the warehouse today.",
    "ORD-1002": "Order ORD-1002 was delivered yesterday.",
    "ORD-1003": "Order ORD-1003 is delayed. The new delivery date is Friday.",
}

FEATURES = {
    "product": "IntraFlow sends and branches WhatsApp conversations from a workflow graph.",
    "steps": ["trigger", "message", "condition", "action", "agent"],
    "actions": {
        "lookup_order": "Reads a sample order. Known ids are ORD-1001, ORD-1002, and ORD-1003. A message without an id uses ORD-1001.",
        "save_lead": "Records the message as a new lead.",
        "handoff": "Stops the bot and tells the customer a person will reply.",
        "ai_reply": "Uses the AI agent orchestrator (product search, order management, or customer support) to craft a reply.",
    },
    "condition_rule": "The first outgoing edge is the yes path. The second outgoing edge is the no path. A quoted phrase in the condition must appear in the message.",
    "test": "POST /api/v1/workflows/{id}/test with {message} asks the parent agent to keep the message on this workflow, then runs the graph.",
    "parent": "The parent agent uses this workspace's use case. It blocks messages that leave the business or the workflow, and replies with a steer back onto that business.",
}


def _chain(nodes: List[dict], edges: List[dict]) -> Dict[str, List[str]]:
    outgoing: Dict[str, List[str]] = {node["id"]: [] for node in nodes}
    known = set(outgoing)
    for edge in edges:
        source = str(edge.get("source") or "")
        target = str(edge.get("target") or "")
        if source in known and target in known and source != target:
            outgoing[source].append(target)
    if any(outgoing.values()):
        return outgoing
    for index in range(len(nodes) - 1):
        outgoing[nodes[index]["id"]].append(nodes[index + 1]["id"])
    return outgoing


def _matches_keywords(raw: str, message: str) -> bool:
    incoming = message.lower()
    parts = [p.strip().strip("'\"").lower() for p in re.split(r"[,;\n]+", raw or "") if p.strip()]
    return any(part in incoming for part in parts)


def _matches_regex(pattern: str, message: str) -> bool:
    if not pattern or not pattern.strip():
        return False
    try:
        return bool(re.search(pattern.strip(), message, re.IGNORECASE))
    except re.error:
        return False


def _matches(condition: str, message: str, mode: str = "auto") -> bool:
    text = (condition or "").strip()
    if not text:
        return False
    if mode == "regex":
        return _matches_regex(text, message)
    if mode == "keywords":
        return _matches_keywords(text, message)

    lowered = text.lower()
    incoming = message.lower()
    quoted = re.findall(r"['\"]([^'\"]+)['\"]", lowered)
    if quoted:
        return any(phrase.lower() in incoming for phrase in quoted)
    if "," in text:
        return _matches_keywords(text, message)
    if text.startswith("/") and text.endswith("/") and len(text) > 2:
        return _matches_regex(text[1:-1], message)
    if any(word in lowered for word in ("person", "human", "agent")):
        return any(word in incoming for word in ("person", "human", "agent", "someone"))
    if "order" in lowered:
        return "order" in incoming or "ord-" in incoming
    if "lead" in lowered or "call" in lowered:
        return any(word in incoming for word in ("call", "book", "price", "quote", "lead"))
    if lowered in incoming:
        return True
    # Natural-language prompt fallback: meaningful word overlap
    stop = {"the", "and", "for", "with", "about", "that", "this", "customer", "user", "message", "asking", "wants"}
    tokens = [t for t in re.findall(r"[a-z0-9]{3,}", lowered) if t not in stop]
    return bool(tokens) and any(tok in incoming for tok in tokens)


async def _matches_async(data: Dict[str, Any], message: str) -> tuple[bool, str]:
    """Evaluate a condition node using keywords, regex, AI prompt, or hybrid."""
    condition = str(data.get("condition") or data.get("label") or "").strip()
    mode = str(data.get("condition_mode") or "auto").lower()
    if not condition:
        return False, "empty"

    if mode == "keywords":
        return _matches_keywords(condition, message), "keywords"
    if mode == "regex":
        return _matches_regex(condition, message), "regex"

    # Hybrid / auto: fast deterministic check first
    if mode in {"auto", "hybrid"}:
        if "," in condition or (condition.startswith("/") and condition.endswith("/") and len(condition) > 2):
            if _matches(condition, message, mode="auto"):
                return True, "keywords_or_regex"
        elif _matches(condition, message, mode="auto"):
            return True, "rule"

    # AI prompt evaluation (for ai_prompt mode, or hybrid/auto fallback when deterministic didn't match)
    from src.config.settings import settings
    import json
    import httpx

    api_key = settings.OPENROUTER_API_KEY or settings.OPENAI_API_KEY
    if api_key:
        base_url = settings.OPENROUTER_BASE_URL if settings.OPENROUTER_API_KEY else "https://api.openai.com/v1"
        try:
            async with httpx.AsyncClient(timeout=8.0) as client:
                resp = await client.post(
                    f"{base_url.rstrip('/')}/chat/completions",
                    headers={
                        "Authorization": f"Bearer {api_key}",
                        "HTTP-Referer": "http://localhost:3000",
                        "X-Title": "IntraFlow",
                    },
                    json={
                        "model": settings.LLM_MODEL or "openai/gpt-4o-mini",
                        "temperature": 0,
                        "max_tokens": 40,
                        "response_format": {"type": "json_object"},
                        "messages": [
                            {
                                "role": "system",
                                "content": (
                                    "Evaluate whether the customer WhatsApp message satisfies the condition. "
                                    'Return JSON: {"matched": true or false}.\n'
                                    f"Condition: {condition}"
                                ),
                            },
                            {"role": "user", "content": message},
                        ],
                    },
                )
            if resp.status_code < 400:
                matched = bool(json.loads(resp.json()["choices"][0]["message"]["content"]).get("matched"))
                return matched, "ai_prompt"
        except Exception:
            pass

    return _matches(condition, message, mode="auto"), "fallback"


def _action_kind(data: Dict[str, Any]) -> str:
    kind = str(data.get("action") or "").lower()
    if kind in {"lookup_order", "save_lead", "handoff", "ai_reply", "product_search", "order_management", "customer_support"}:
        return kind
    label = str(data.get("label") or "").lower()
    if "hand" in label or "person" in label:
        return "handoff"
    if "lead" in label:
        return "save_lead"
    if "ai" in label or "agent" in label or "llm" in label:
        return "ai_reply"
    if "order" in label or "look" in label or "track" in label:
        return "lookup_order"
    return "lookup_order"


def _run_action(data: Dict[str, Any], message: str) -> str:
    kind = _action_kind(data)
    if kind == "lookup_order":
        found = re.search(r"ORD-\d+", message, re.IGNORECASE)
        order_id = found.group(0).upper() if found else "ORD-1001"
        return ORDERS.get(order_id, f"I could not find order {order_id}.")
    if kind == "save_lead":
        snippet = message.strip()[:80] or "the latest message"
        return f"Saved a lead from: {snippet}"
    if kind in {"ai_reply", "product_search", "order_management", "customer_support"}:
        return f"Agent ({kind}) handled: {message.strip()[:80]}"
    return "A person from the team will take this chat."


def _format_api_response(payload: Any, message: str) -> str:
    """Format an external product/business API JSON response into a clean WhatsApp reply."""
    if isinstance(payload, dict) and isinstance(payload.get("products"), list):
        items = payload["products"][:5]
        if not items:
            return f"No products matched '{message.strip()[:60]}'."
        lines = ["Here is what we have available:"]
        for p in items:
            name = p.get("name") or p.get("title") or "Item"
            brand = f" ({p['brand']})" if p.get("brand") else ""
            cat = f" · {p['category']}" if p.get("category") else ""
            price = f" — ${p['price']}" if p.get("price") is not None else ""
            if "in_stock" in p:
                stock = f" [In stock: {p.get('stock_qty', 'Yes')}]" if p["in_stock"] else " [Out of stock]"
            else:
                stock = ""
            lines.append(f"• {name}{brand}{cat}{price}{stock}")
        return "\n".join(lines)
    if isinstance(payload, dict):
        for key in ("reply", "message", "answer", "text"):
            if isinstance(payload.get(key), str) and payload[key].strip():
                return payload[key].strip()
        return "; ".join(f"{k}: {v}" for k, v in list(payload.items())[:6])
    return str(payload)[:500]


async def _fetch_external_api(api_url: str, message: str, api_key: str = "", method: str = "GET") -> Any:
    """Fetch live data from a configured external API endpoint."""
    import httpx

    headers = {"Accept": "application/json"}
    if api_key:
        headers["Authorization"] = f"Bearer {api_key}"
    async with httpx.AsyncClient(timeout=10.0) as client:
        if method.upper() == "POST":
            resp = await client.post(api_url, json={"q": message}, headers=headers)
        else:
            resp = await client.get(api_url, params={"q": message}, headers=headers)
        resp.raise_for_status()
        return resp.json()


async def _run_agent_node(
    data: Dict[str, Any],
    message: str,
    business: Optional[Dict[str, Any]] = None,
    api_data: Any = None,
) -> str:
    """Invoke external API (if configured) and/or AgentOrchestrator for an agentic workflow step."""
    from src.config.settings import settings

    agent_type = str(data.get("agent_type") or "general").lower()
    api_url = str(data.get("api_url") or settings.PRODUCT_API_URL or "").strip()
    api_key = str(data.get("api_key") or settings.PRODUCT_API_KEY or "").strip()
    if api_data is None and api_url:
        try:
            api_data = await _fetch_external_api(api_url, message, api_key=api_key)
        except Exception:
            api_data = None

    try:
        from src.agents.orchestrator import AgentOrchestrator
        from src.agents.catalog import enabled_map

        orchestrator = AgentOrchestrator()
        if orchestrator.llm is not None:
            prompt_msg = message
            if api_data is not None:
                prompt_msg = (
                    f"Agent role: {agent_type}\n"
                    f"Customer question: {message}\n"
                    f"Live API data: {str(api_data)[:1500]}\n"
                    "Answer concisely using only the live API data."
                )
            result = await orchestrator.process_message(
                user_id="workflow-runner",
                message=prompt_msg,
                context={
                    "business": business or {},
                    "enabled_agents": enabled_map(business or {}),
                    "agent_type": agent_type,
                    "node_instruction": data.get("message") or data.get("label") or "",
                },
            )
            reply = (result or {}).get("response") or ""
            if reply and "encountered an error" not in reply.lower():
                return reply
    except Exception:
        pass

    if api_data is not None:
        return _format_api_response(api_data, message)
    if agent_type == "order_management":
        return _run_action({"action": "lookup_order"}, message)
    if agent_type == "lead_qualification":
        return _run_action({"action": "save_lead"}, message)
    return f"Thanks for reaching out about '{message.strip()[:80]}'. How else can I help?"


def run_workflow(definition: Dict[str, Any], message: str) -> Dict[str, Any]:
    """Walk the graph once and collect the WhatsApp replies."""
    nodes = definition.get("nodes") or []
    if not nodes:
        raise ValueError("This workflow has no steps.")
    by_id = {node["id"]: node for node in nodes}
    outgoing = _chain(nodes, definition.get("edges") or [])
    current: Optional[str] = next((node["id"] for node in nodes if node.get("type") == "trigger"), nodes[0]["id"])
    trace: List[Dict[str, Any]] = []
    replies: List[str] = []
    seen = set()

    while current and current not in seen and len(trace) < 100:
        seen.add(current)
        node = by_id[current]
        data = node.get("data") or {}
        node_type = node.get("type")
        step: Dict[str, Any] = {
            "id": current,
            "type": node_type,
            "label": data.get("label") or node_type,
        }
        children = outgoing.get(current, [])
        if node_type == "message":
            text = data.get("message") or data.get("label") or ""
            step["output"] = text
            if text:
                replies.append(text)
            current = children[0] if children else None
        elif node_type == "condition":
            matched = _matches(
                data.get("condition") or data.get("label") or "",
                message,
                mode=str(data.get("condition_mode") or "auto").lower(),
            )
            step["matched"] = matched
            step["output"] = "yes" if matched else "no"
            if not children:
                current = None
            elif len(children) == 1:
                current = children[0]
            else:
                current = children[0] if matched else children[1]
        elif node_type == "action":
            text = _run_action(data, message)
            step["action"] = _action_kind(data)
            step["output"] = text
            replies.append(text)
            current = children[0] if children else None
        elif node_type == "agent":
            text = _run_action({"action": "ai_reply", **data}, message)
            step["action"] = "ai_reply"
            step["output"] = text
            replies.append(text)
            current = children[0] if children else None
        else:
            step["output"] = "Message received."
            current = children[0] if children else None
        trace.append(step)

    return {
        "message": message,
        "reply": "\n".join(replies),
        "replies": replies,
        "trace": trace,
    }


def _score_workflow(wf: Dict[str, Any], message: str) -> int:
    """Deterministic keyword-overlap score for multi-flow routing fallback."""
    tokens = set(re.findall(r"[a-z0-9]{3,}", message.lower()))
    if not tokens:
        return 0
    parts = [str(wf.get("name") or ""), str(wf.get("description") or "")]
    for node in (wf.get("definition") or {}).get("nodes") or []:
        data = node.get("data") or {}
        parts.extend([
            str(data.get("label") or ""),
            str(data.get("condition") or ""),
            str(data.get("action") or ""),
        ])
    haystack = " ".join(parts).lower()
    score = sum(2 for tok in tokens if tok in haystack)
    if ("ord-" in message.lower() or "order" in tokens) and ("order" in haystack or "lookup_order" in haystack):
        score += 5
    return score


async def select_workflow_for_message(
    workflows: List[Dict[str, Any]],
    message: str,
    business: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """Pick the best-matching ACTIVE workflow for an incoming message using AI with keyword fallback."""
    if len(workflows) <= 1:
        return workflows[0]

    from src.config.settings import settings
    import json
    import httpx

    api_key = settings.OPENROUTER_API_KEY or settings.OPENAI_API_KEY
    if api_key:
        catalog = [
            {
                "id": str(wf["id"]),
                "name": wf.get("name") or "",
                "description": wf.get("description") or "",
            }
            for wf in workflows
        ]
        base_url = settings.OPENROUTER_BASE_URL if settings.OPENROUTER_API_KEY else "https://api.openai.com/v1"
        try:
            async with httpx.AsyncClient(timeout=8.0) as client:
                resp = await client.post(
                    f"{base_url.rstrip('/')}/chat/completions",
                    headers={
                        "Authorization": f"Bearer {api_key}",
                        "HTTP-Referer": "http://localhost:3000",
                        "X-Title": "IntraFlow",
                    },
                    json={
                        "model": settings.LLM_MODEL or "openai/gpt-4o-mini",
                        "temperature": 0,
                        "max_tokens": 60,
                        "response_format": {"type": "json_object"},
                        "messages": [
                            {
                                "role": "system",
                                "content": (
                                    "Pick the single best workflow id for the customer message. "
                                    'Return JSON: {"workflow_id": "<id>"}.\n'
                                    f"Workflows: {json.dumps(catalog)}"
                                ),
                            },
                            {"role": "user", "content": message},
                        ],
                    },
                )
            if resp.status_code < 400:
                chosen_id = str(json.loads(resp.json()["choices"][0]["message"]["content"]).get("workflow_id") or "")
                match = next((wf for wf in workflows if str(wf["id"]) == chosen_id), None)
                if match is not None:
                    return match
        except Exception:
            pass

    ranked = sorted(workflows, key=lambda wf: _score_workflow(wf, message), reverse=True)
    return ranked[0]


async def run_workflow_async(
    definition: Dict[str, Any],
    message: str,
    business: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """Async graph runner supporting AI/agent steps alongside deterministic nodes."""
    nodes = definition.get("nodes") or []
    if not nodes:
        raise ValueError("This workflow has no steps.")
    by_id = {node["id"]: node for node in nodes}
    outgoing = _chain(nodes, definition.get("edges") or [])
    current: Optional[str] = next((node["id"] for node in nodes if node.get("type") == "trigger"), nodes[0]["id"])
    trace: List[Dict[str, Any]] = []
    replies: List[str] = []
    seen = set()
    last_api_data: Any = None

    while current and current not in seen and len(trace) < 100:
        seen.add(current)
        node = by_id[current]
        data = node.get("data") or {}
        node_type = node.get("type")
        step: Dict[str, Any] = {
            "id": current,
            "type": node_type,
            "label": data.get("label") or node_type,
        }
        children = outgoing.get(current, [])
        if node_type == "message":
            text = data.get("message") or data.get("label") or ""
            step["output"] = text
            if text:
                replies.append(text)
            current = children[0] if children else None
        elif node_type == "condition":
            matched, method = await _matches_async(data, message)
            step["matched"] = matched
            step["method"] = method
            step["output"] = "yes" if matched else "no"
            if not children:
                current = None
            elif len(children) == 1:
                current = children[0]
            else:
                current = children[0] if matched else children[1]
        elif node_type == "api":
            tenant_apis = list((business or {}).get("apis") or [])
            api_id = str(data.get("api_id") or "")
            api_cfg = next((item for item in tenant_apis if item.get("id") == api_id), None)
            api_url = (api_cfg or {}).get("url") or str(data.get("api_url") or "")
            api_key = (api_cfg or {}).get("api_key") or str(data.get("api_key") or "")
            method = (api_cfg or {}).get("method") or "GET"
            if api_url:
                try:
                    last_api_data = await _fetch_external_api(api_url, message, api_key=api_key, method=method)
                    formatted = _format_api_response(last_api_data, message)
                except Exception as exc:
                    formatted = f"API call failed: {exc}"
            else:
                formatted = "No API selected for this step."
            step["api_id"] = api_id
            step["output"] = formatted
            # If this is the last step (no downstream agent/message), send formatted API response
            next_node = by_id.get(children[0]) if children else None
            if not next_node or next_node.get("type") not in {"agent", "message"}:
                replies.append(formatted)
            current = children[0] if children else None
        elif node_type == "action":
            kind = _action_kind(data)
            if kind in {"ai_reply", "product_search", "order_management", "customer_support"}:
                text = await _run_agent_node(data, message, business=business, api_data=last_api_data)
            else:
                text = _run_action(data, message)
            step["action"] = kind
            step["output"] = text
            replies.append(text)
            current = children[0] if children else None
        elif node_type == "agent":
            text = await _run_agent_node(data, message, business=business, api_data=last_api_data)
            step["agent_type"] = str(data.get("agent_type") or "general")
            step["action"] = "ai_reply"
            step["output"] = text
            replies.append(text)
            current = children[0] if children else None
        else:
            step["output"] = "Message received."
            current = children[0] if children else None
        trace.append(step)

    return {
        "message": message,
        "reply": "\n".join(replies),
        "replies": replies,
        "trace": trace,
    }


def _score_workflow(wf: Dict[str, Any], message: str) -> int:
    """Deterministic keyword-overlap score for multi-flow routing fallback."""
    tokens = set(re.findall(r"[a-z0-9]{3,}", message.lower()))
    if not tokens:
        return 0
    parts = [str(wf.get("name") or ""), str(wf.get("description") or "")]
    for node in (wf.get("definition") or {}).get("nodes") or []:
        data = node.get("data") or {}
        parts.extend([
            str(data.get("label") or ""),
            str(data.get("condition") or ""),
            str(data.get("action") or ""),
        ])
    haystack = " ".join(parts).lower()
    score = sum(2 for tok in tokens if tok in haystack)
    if ("ord-" in message.lower() or "order" in tokens) and ("order" in haystack or "lookup_order" in haystack):
        score += 5
    return score


async def select_workflow_for_message(
    workflows: List[Dict[str, Any]],
    message: str,
    business: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """Pick the best-matching ACTIVE workflow for an incoming message using AI with keyword fallback."""
    if len(workflows) <= 1:
        return workflows[0]

    from src.config.settings import settings
    import json
    import httpx

    api_key = settings.OPENROUTER_API_KEY or settings.OPENAI_API_KEY
    if api_key:
        catalog = [
            {
                "id": str(wf["id"]),
                "name": wf.get("name") or "",
                "description": wf.get("description") or "",
            }
            for wf in workflows
        ]
        base_url = settings.OPENROUTER_BASE_URL if settings.OPENROUTER_API_KEY else "https://api.openai.com/v1"
        try:
            async with httpx.AsyncClient(timeout=8.0) as client:
                resp = await client.post(
                    f"{base_url.rstrip('/')}/chat/completions",
                    headers={
                        "Authorization": f"Bearer {api_key}",
                        "HTTP-Referer": "http://localhost:3000",
                        "X-Title": "IntraFlow",
                    },
                    json={
                        "model": settings.LLM_MODEL or "openai/gpt-4o-mini",
                        "temperature": 0,
                        "max_tokens": 60,
                        "response_format": {"type": "json_object"},
                        "messages": [
                            {
                                "role": "system",
                                "content": (
                                    "Pick the single best workflow id for the customer message. "
                                    'Return JSON: {"workflow_id": "<id>"}.\n'
                                    f"Workflows: {json.dumps(catalog)}"
                                ),
                            },
                            {"role": "user", "content": message},
                        ],
                    },
                )
            if resp.status_code < 400:
                chosen_id = str(json.loads(resp.json()["choices"][0]["message"]["content"]).get("workflow_id") or "")
                match = next((wf for wf in workflows if str(wf["id"]) == chosen_id), None)
                if match is not None:
                    return match
        except Exception:
            pass

    ranked = sorted(workflows, key=lambda wf: _score_workflow(wf, message), reverse=True)
    return ranked[0]
