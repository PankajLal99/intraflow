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
    "advanced_steps": ["menu", "template", "api", "mcp_tool"],
    "actions": {
        "lookup_order": "Reads a sample order. Known ids are ORD-1001, ORD-1002, and ORD-1003. A message without an id uses ORD-1001.",
        "save_lead": "Records the message as a new lead.",
        "handoff": "Stops the bot and tells the customer a person will reply.",
        "ai_reply": "Uses the AI agent orchestrator (product search, order management, or customer support) to craft a reply.",
    },
    "condition_rule": "Define yes_condition and no_condition. The first matching branch runs; if neither matches, the trace is unmatched. Edges carry explicit branch=yes or branch=no.",
    "test": "POST /api/v1/workflows/{id}/test with {message} asks the parent agent to keep the message on this workflow, then runs the graph.",
    "parent": "The parent agent uses this workspace's use case. It blocks messages that leave the business or the workflow, and replies with a steer back onto that business.",
}


def _chain(nodes: List[dict], edges: List[dict]) -> Dict[str, List[str]]:
    outgoing: Dict[str, List[str]] = {node["id"]: [] for node in nodes}
    known = set(outgoing)
    condition_ids = {str(node.get("id") or "") for node in nodes if node.get("type") == "condition"}
    condition_edges: Dict[str, Dict[str, str]] = {node_id: {} for node_id in condition_ids}
    legacy_condition_edges: Dict[str, List[str]] = {node_id: [] for node_id in condition_ids}
    for edge in edges:
        source = str(edge.get("source") or "")
        target = str(edge.get("target") or "")
        if source in known and target in known and source != target:
            branch = str(edge.get("branch") or "").lower()
            if source in condition_ids and branch in {"yes", "no"}:
                condition_edges[source][branch] = target
            elif source in condition_ids:
                legacy_condition_edges[source].append(target)
            else:
                outgoing[source].append(target)
    for source in condition_ids:
        labeled = condition_edges[source]
        legacy = legacy_condition_edges[source]
        fallback = iter(legacy)
        yes_target = labeled.get("yes") or next(fallback, "")
        no_target = labeled.get("no") or next(fallback, "")
        if yes_target:
            outgoing[source].append(yes_target)
        if no_target:
            outgoing[source].append(no_target)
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
    incoming = message.lower()
    if not text:
        return False
    if mode == "regex":
        return _matches_regex(text, message)
    if mode == "keywords":
        return _matches_keywords(text, message)
    if mode == "ai_prompt":
        negated = re.search(
            r"\b(?:is not|isn't|does not|doesn't|not asking|not reporting)\b(?:\s+\w+){0,2}\s+(?:about|for)?\s*(.+)",
            text,
            re.IGNORECASE,
        )
        if negated:
            terms = [
                re.sub(r"^(?:an?|the)\s+", "", item.strip(" .!?,").lower())
                for item in re.split(r",|\s+or\s+", negated.group(1))
            ]
            terms = [term for term in terms if term]
            if terms:
                return not any(term in incoming for term in terms)
        rule_numbers_text = re.split(r"\bout of\b|/\d+\b", text, maxsplit=1, flags=re.IGNORECASE)[0]
        number_words = {
            "zero": 0,
            "one": 1,
            "two": 2,
            "three": 3,
            "four": 4,
            "five": 5,
            "six": 6,
            "seven": 7,
            "eight": 8,
            "nine": 9,
            "ten": 10,
        }
        incoming_numbers = [int(value) for value in re.findall(r"\b\d+\b", message)]
        incoming_numbers.extend(
            number_words[word]
            for word in re.findall(r"\b(?:zero|one|two|three|four|five|six|seven|eight|nine|ten)\b", message, re.IGNORECASE)
            if word.lower() in number_words
        )
        if incoming_numbers:
            range_match = re.search(r"\b(?:from|between)\s+(-?\d+)\s+(?:to|through|and)\s+(-?\d+)\b", rule_numbers_text, re.IGNORECASE)
            if range_match:
                start, end = sorted((int(range_match.group(1)), int(range_match.group(2))))
                return any(start <= value <= end for value in incoming_numbers)
            rule_numbers = {int(value) for value in re.findall(r"\b\d+\b", rule_numbers_text)}
            if rule_numbers:
                return any(value in rule_numbers for value in incoming_numbers)

    lowered = text.lower()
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
    if mode == "ai_prompt" and _matches(condition, message, mode="ai_prompt"):
        return True, "plain_english_rule"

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
                                    "Interpret number words such as one, two, three, four, and five as numbers. "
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

    return _matches(condition, message, mode=mode), "fallback"


def _condition_targets(edges: List[dict], source: str) -> tuple[str, str]:
    yes_target = ""
    no_target = ""
    legacy: List[str] = []
    for edge in edges:
        if str(edge.get("source") or "") != source:
            continue
        target = str(edge.get("target") or "")
        branch = str(edge.get("branch") or "").lower()
        if branch == "yes":
            yes_target = target
        elif branch == "no":
            no_target = target
        elif target:
            legacy.append(target)
    legacy_iter = iter(legacy)
    return (
        yes_target or next(legacy_iter, ""),
        no_target or next(legacy_iter, ""),
    )


def _evaluate_condition_sync(data: Dict[str, Any], message: str) -> tuple[str, str]:
    yes_condition = str(data.get("yes_condition") or data.get("condition") or data.get("label") or "")
    mode = str(data.get("condition_mode") or "auto").lower()
    if _matches(yes_condition, message, mode=mode):
        return "yes", mode
    no_condition = str(data.get("no_condition") or "").strip()
    if no_condition:
        if _matches(no_condition, message, mode=mode):
            return "no", mode
        return "unmatched", mode
    return "no", "legacy-complement"


async def _evaluate_condition_async(data: Dict[str, Any], message: str) -> tuple[str, str]:
    yes_data = {**data, "condition": data.get("yes_condition") or data.get("condition") or ""}
    matched, method = await _matches_async(yes_data, message)
    if matched:
        return "yes", method
    no_condition = str(data.get("no_condition") or "").strip()
    if no_condition:
        no_data = {**data, "condition": no_condition}
        no_matched, no_method = await _matches_async(no_data, message)
        if no_matched:
            return "no", no_method
        return "unmatched", f"{method}+{no_method}"
    return "no", "legacy-complement"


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


PART_CATEGORY_RULES = [
    ("Display / Folder", ("display", "folder", "combo", "screen", "lcd", "oled", "amoled", "touch", "glass", "fol ")),
    ("PCB / Sub Board", ("pcb", "sub board", "subboard", "board")),
    ("Ringer Box", ("ringer", "speaker", "buzzer")),
    ("Frame / Middle", ("frame", "housing", "chassis", "bezel")),
    ("Back Panel", ("panel", "back glass", "cover")),
    ("Battery", ("battery", "bt ")),
    ("Charging Flex", ("flex", "charging", "port", "connector", "ic")),
    ("Camera / Mic", ("camera", "mic", "sim tray")),
    ("Repair Machine", ("machine", "oca", "separator", "microscope", "smd", "soldering", "blower")),
]


def _detect_part_category(text: str) -> Optional[str]:
    low = (text or "").lower()
    for cat, kws in PART_CATEGORY_RULES:
        if any(kw in low for kw in kws):
            return cat
    return None


def _summarize_mcp_categories(payload: Any) -> Dict[str, List[Dict[str, Any]]]:
    items = payload.get("result") if isinstance(payload, dict) and isinstance(payload.get("result"), list) else []
    grouped: Dict[str, List[Dict[str, Any]]] = {}
    for item in items:
        if not isinstance(item, dict):
            continue
        name = str(item.get("name") or "")
        raw_cat = str(item.get("category_name") or "").strip()
        cat = _detect_part_category(raw_cat) or (raw_cat.title() if raw_cat else None) or _detect_part_category(name) or "Other Parts"
        grouped.setdefault(cat, []).append(item)
    return grouped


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
    recent_messages: Optional[List[Dict[str, Any]]] = None,
) -> str:
    """Invoke external API (if configured) and/or AgentOrchestrator for an agentic workflow step."""
    from src.agents.scope_guard import evaluate_system_scope, sanitize_agent_output
    from src.config.settings import settings

    guard_mode = str((business or {}).get("parent_guard_mode") or "fast_hybrid").lower()
    scope_dec = evaluate_system_scope(message, business=business, mode="customer")
    if not scope_dec.allow and not (guard_mode == "monitor_only" and scope_dec.reason == "off_context"):
        return scope_dec.reply

    agent_type = str(data.get("agent_type") or "general").lower()
    if (
        agent_type == "product_search"
        and isinstance(api_data, dict)
        and isinstance(api_data.get("result"), list)
        and len(api_data["result"]) == 0
    ):
        return f"No exact match found for '{message.strip()}' in our catalog. Please check the model name or part and try again."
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
            shop_bits = []
            if business:
                for k, label in (
                    ("shop_name", "Shop Name"),
                    ("shop_address", "Shop Address"),
                    ("calling_number", "Phone / WhatsApp"),
                    ("categories", "Categories"),
                    ("brands", "Brands"),
                    ("google_maps_url", "Google Maps"),
                    ("instagram_url", "Instagram"),
                ):
                    if business.get(k):
                        shop_bits.append(f"{label}: {business[k]}")
            shop_ctx = ("\nShop Profile:\n" + "\n".join(shop_bits)) if shop_bits else ""
            prompt_msg = message
            if api_data is not None:
                if isinstance(api_data, dict) and isinstance(api_data.get("result"), list):
                    compact_items = [
                        {
                            k: it.get(k)
                            for k in ("id", "name", "sku", "category_name", "brand_name", "stock_quantity", "available_quantity", "selling_price")
                            if it.get(k) is not None
                        }
                        for it in api_data["result"][:30]
                        if isinstance(it, dict)
                    ]
                    api_payload_str = json.dumps(compact_items, ensure_ascii=False)
                else:
                    api_payload_str = str(api_data)[:6000]
                prompt_msg = (
                    f"Agent role: {agent_type}{shop_ctx}\n"
                    f"Customer question: {message}\n"
                    f"Live API/MCP data ({len(api_data.get('result', [])) if isinstance(api_data, dict) else 1} items): {api_payload_str}\n"
                    "Keep the reply crisp (1-2 short sentences max). Use only the live API/MCP data. "
                    "Do NOT say 'call or WhatsApp' or mention any phone number unless the customer explicitly asked for shop address or contact."
                )
            elif shop_ctx:
                prompt_msg = (
                    f"Agent role: {agent_type}{shop_ctx}\n"
                    f"Customer question: {message}\n"
                    "Keep the reply crisp (1-2 short sentences max). "
                    "Do NOT mention call/WhatsApp/phone numbers unless the customer explicitly asked for shop address or contact."
                )
            result = await orchestrator.process_message(
                user_id="workflow-runner",
                message=prompt_msg,
                context={
                    "business": business or {},
                    "enabled_agents": enabled_map(business or {}),
                    "agent_type": agent_type,
                    "node_instruction": data.get("message") or data.get("label") or "",
                    "recent_messages": recent_messages or [],
                },
            )
            reply = (result or {}).get("response") or ""
            if reply and "encountered an error" not in reply.lower():
                clean_reply, _ = sanitize_agent_output(reply, business=business, mode="customer")
                return clean_reply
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
            branch, method = _evaluate_condition_sync(data, message)
            step["matched"] = branch == "yes"
            step["method"] = method
            step["output"] = branch
            yes_target, no_target = _condition_targets(definition.get("edges") or [], current)
            current = yes_target if branch == "yes" else no_target if branch == "no" else None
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
        "paused": False,
        "next_node_id": None,
        "menu_options": [],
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
    start_node_id: Optional[str] = None,
    session_state: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """Async graph runner supporting AI/agent steps, interactive menus, and wait-for-reply pausing."""
    nodes = definition.get("nodes") or []
    if not nodes:
        raise ValueError("This workflow has no steps.")
    by_id = {node["id"]: node for node in nodes}
    outgoing = _chain(nodes, definition.get("edges") or [])
    if start_node_id and start_node_id in by_id:
        current: Optional[str] = start_node_id
    else:
        current = next((node["id"] for node in nodes if node.get("type") == "trigger"), nodes[0]["id"])
    trace: List[Dict[str, Any]] = []
    replies: List[str] = []
    seen = set()
    last_api_data: Any = None
    next_node_id: Optional[str] = None
    menu_options: List[str] = []
    template_dispatch: Optional[Dict[str, Any]] = None
    cta_buttons: List[Dict[str, str]] = []
    pending_query: Optional[str] = None
    state = dict(session_state or {})
    cart_items: List[Dict[str, Any]] = list(state.get("cart_items") or [])
    last_products: List[Dict[str, Any]] = list(state.get("last_products") or [])
    last_query: str = str(state.get("last_query") or "")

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
        if node_type in {"message", "menu", "template"}:
            tpl_name = str(data.get("template_name") or "").strip()
            text = str(data["message"] if "message" in data else (data.get("label") or "")).strip()
            if tpl_name and not text:
                try:
                    from src.api.whatsapp_routes import BUILTIN_TEMPLATES, CUSTOM_TEMPLATES
                    tpl = CUSTOM_TEMPLATES.get(tpl_name) or next((t for t in BUILTIN_TEMPLATES if t.get("name") == tpl_name), None)
                    if tpl:
                        text = next((c.get("text") or "" for c in (tpl.get("components") or []) if c.get("type") == "BODY"), "")
                except Exception:
                    pass
            tpl_params = [str(p) for p in (data.get("template_params") or [])]
            for idx, val in enumerate(tpl_params):
                text = text.replace(f"{{{{{idx + 1}}}}}", val)
            if tpl_name:
                template_dispatch = {
                    "name": tpl_name,
                    "language": str(data.get("template_language") or "en_US"),
                    "params": tpl_params,
                }
                step["template_name"] = tpl_name
            opts = [str(o).strip() for o in (data.get("options") or []) if str(o).strip()]
            step["input"] = message
            step["output"] = text
            if data.get("wait_for_reply") or node_type == "menu":
                step["thought"] = (
                    f"Sent interactive menu with {len(opts)} options and paused to wait for customer reply."
                    if opts
                    else "Sent message and paused to wait for customer reply."
                )
            elif tpl_name:
                step["thought"] = f"Rendered Meta WhatsApp template '{tpl_name}' and queued for delivery."
            else:
                step["thought"] = "Sent static workflow message and continued to next step."
            if text:
                replies.append(text)
            if opts:
                menu_options = opts
                step["options"] = opts
            if data.get("wait_for_reply") or node_type == "menu":
                next_node_id = children[0] if children else None
                step["waiting_for_reply"] = True
                step["next_node_id"] = next_node_id
                trace.append(step)
                break
            current = children[0] if children else None
        elif node_type == "condition":
            branch, method = await _evaluate_condition_async(data, message)
            yes_expr = str(data.get("yes_condition") or data.get("condition") or data.get("label") or "").strip()
            no_expr = str(data.get("no_condition") or "").strip()
            no_summary = f"No rule '{no_expr}'" if no_expr else "legacy No fallback"
            step["input"] = message
            step["matched"] = branch == "yes"
            step["method"] = method
            step["thought"] = (
                f"Yes rule '{yes_expr}'; {no_summary}"
                f" -> {branch.upper()}."
            )
            step["output"] = branch
            yes_target, no_target = _condition_targets(definition.get("edges") or [], current)
            current = yes_target if branch == "yes" else no_target if branch == "no" else None
        elif node_type == "api":
            tenant_apis = list((business or {}).get("apis") or [])
            api_id = str(data.get("api_id") or "")
            api_cfg = next((item for item in tenant_apis if item.get("id") == api_id), None)
            api_url = (api_cfg or {}).get("url") or str(data.get("api_url") or "")
            api_key = (api_cfg or {}).get("api_key") or str(data.get("api_key") or "")
            method = (api_cfg or {}).get("method") or "GET"
            step["input"] = message
            if api_url:
                try:
                    last_api_data = await _fetch_external_api(api_url, message, api_key=api_key, method=method)
                    formatted = _format_api_response(last_api_data, message)
                    step["thought"] = f"Called {method} {api_url} with query '{message[:60]}' and received JSON payload."
                except Exception as exc:
                    formatted = f"API call failed: {exc}"
                    step["thought"] = f"Called {method} {api_url} -> error: {exc}"
            else:
                formatted = "No API selected for this step."
                step["thought"] = "Skipped API call because no endpoint was configured."
            step["api_id"] = api_id
            step["output"] = formatted
            # If this is the last step (no downstream agent/message), send formatted API response
            next_node = by_id.get(children[0]) if children else None
            if not next_node or next_node.get("type") not in {"agent", "message"}:
                replies.append(formatted)
            current = children[0] if children else None
        elif node_type == "mcp_tool":
            mcp_cfg = dict((business or {}).get("client_mcp") or {})
            tool_name = str(data.get("tool_name") or "search_products")
            step["input"] = message
            step["tool_name"] = tool_name
            mcp_url = str(mcp_cfg.get("url") or "").strip()
            secret = str(mcp_cfg.get("secret") or "").strip()
            if mcp_url and secret:
                try:
                    from src.services.client_mcp_service import ClientMCPClient, mint_client_mcp_jwt
                    args = dict(data.get("arguments") or {})
                    if tool_name == "search_products" and "search" not in args:
                        args["search"] = message.strip()[:120] or "a"
                    base_perms = list(mcp_cfg.get("default_permissions") or ["products"])
                    if tool_name in {
                        "list_waba_groups",
                        "create_or_update_waba_group",
                        "link_customer_waba_group",
                        "link_catalog_waba_group",
                        "sync_mt_employees",
                        "get_stock_update_preview",
                        "dispatch_morning_stock_updates",
                        "create_payment_reminder",
                        "list_due_payment_reminders",
                        "send_payment_reminder",
                        "notify_attendance_checkin",
                        "send_credit_invoice_image_to_group",
                        "list_categories_and_brands",
                        "search_customers",
                        "list_out_of_stock_products",
                        "list_low_stock_products",
                    } and "admin_waba" not in base_perms:
                        base_perms.append("admin_waba")
                    jwt_tok = mint_client_mcp_jwt(
                        secret=secret,
                        tenant_id=str(mcp_cfg.get("tenant_id") or "default"),
                        issuer=str(mcp_cfg.get("issuer") or "intraflow"),
                        audience=str(mcp_cfg.get("audience") or "inventory-manager-mcp"),
                        subject="workflow-runner",
                        is_customer=True,
                        customer_id="public-catalog",
                        customer_name="WhatsApp Visitor",
                        store_id=mcp_cfg.get("store_id"),
                        permissions=base_perms,
                    )
                    mcp_client = ClientMCPClient(mcp_url, jwt_tok)
                    if tool_name == "search_products":
                        q_orig = str(args.get("search") or "")
                        variants = [q_orig]
                        q_low_v = q_orig.lower()
                        if "zenphone" in q_low_v:
                            variants.append(re.sub(r"zenphone", "zenfone", q_orig, flags=re.I))
                        elif "zenfone" in q_low_v:
                            variants.append(re.sub(r"zenfone", "zenphone", q_orig, flags=re.I))
                        if re.search(r"\bmax\b", q_low_v):
                            variants.append(re.sub(r"\bmax\b", "maxx", q_orig, flags=re.I))
                        words = q_orig.split()
                        if len(words) >= 3:
                            variants.append(" ".join(words[1:]))
                        uniq_variants = list(dict.fromkeys(v.strip() for v in variants if v.strip()))[:3]
                        if len(uniq_variants) > 1:
                            import asyncio
                            res_list = await asyncio.gather(
                                *[mcp_client.call_tool(tool_name, {**args, "search": v}) for v in uniq_variants],
                                return_exceptions=True,
                            )
                            merged: List[Dict[str, Any]] = []
                            seen_ids = set()
                            for res in res_list:
                                if isinstance(res, dict) and isinstance(res.get("result"), list):
                                    for it in res["result"]:
                                        key = (it.get("source"), it.get("id") or it.get("name"))
                                        if key not in seen_ids:
                                            seen_ids.add(key)
                                            merged.append(it)
                            last_api_data = {"result": merged}
                        else:
                            last_api_data = await mcp_client.call_tool(tool_name, args)
                    else:
                        last_api_data = await mcp_client.call_tool(tool_name, args)
                    formatted = _format_api_response(last_api_data, message)
                    step["thought"] = f"Called Client MCP tool '{tool_name}' at {mcp_url}."
                except Exception as exc:
                    formatted = f"Client MCP call failed: {exc}"
                    step["thought"] = f"Client MCP tool '{tool_name}' failed: {exc}"
            else:
                formatted = "Client MCP URL/secret not configured yet for this workspace."
                step["thought"] = "Skipped Client MCP call because client_mcp url/secret is not configured."
            step["output"] = formatted
            next_node = by_id.get(children[0]) if children else None
            # Strict model-token grounding: if user named a model number (e.g. '20' in 'iPhone 20', 'a14'), drop unrelated fuzzy matches
            if tool_name == "search_products" and isinstance(last_api_data, dict) and isinstance(last_api_data.get("result"), list):
                model_tokens = re.findall(r"\b(?:[a-z]?\d{1,3}[a-z]?)\b", message.lower())
                model_tokens = [t for t in model_tokens if t not in {"5g", "4g", "1pc", "2pc", "pcs"}]
                if model_tokens:
                    strict = [
                        it for it in last_api_data["result"]
                        if all(re.search(rf"(?<![a-z0-9]){re.escape(tok)}(?![a-z0-9])", str(it.get("name") or "").lower()) for tok in model_tokens)
                    ]
                    last_api_data = {"result": strict}

            # Smart category-count disambiguation: if multiple categories found and user hasn't specified one, ask & wait!
            grouped_cats = _summarize_mcp_categories(last_api_data)
            concrete_cat = _detect_part_category(message)
            if tool_name == "search_products" and isinstance(last_api_data, dict) and isinstance(last_api_data.get("result"), list):
                last_products = [
                    {
                        "id": it.get("id") or it.get("catalog_product_id"),
                        "name": it.get("name"),
                        "sku": it.get("sku"),
                        "source": it.get("source") or "catalog",
                    }
                    for it in last_api_data["result"][:25]
                    if it.get("id") or it.get("catalog_product_id")
                ]
                last_query = message.strip()
            if tool_name == "search_products" and len(grouped_cats) > 1 and concrete_cat is None:
                counts_summary = ", ".join(f"{len(v)} {k}" for k, v in grouped_cats.items())
                clarify = (
                    f"For '{message.strip()}', we found: {counts_summary}.\n"
                    "Which category do you want? Please specify (e.g., Frame, PCB, Ringer Box, or Display)."
                )
                replies.append(clarify)
                menu_options = [k.split(" / ")[0] for k in list(grouped_cats.keys())[:8]]
                next_node_id = current
                pending_query = message.strip()
                step["waiting_for_reply"] = True
                step["next_node_id"] = current
                step["thought"] = (
                    f"Found {len(grouped_cats)} categories ({counts_summary}); asking customer to specify a concrete category before proceeding."
                )
                step["output"] = clarify
                trace.append(step)
                break
            if concrete_cat and isinstance(last_api_data, dict) and isinstance(last_api_data.get("result"), list):
                filtered = [
                    it for it in last_api_data["result"]
                    if (_detect_part_category(str(it.get("name") or "")) or "Other Parts") == concrete_cat
                ]
                if filtered:
                    last_api_data = {"result": filtered}
                    last_products = [
                        {
                            "id": it.get("id") or it.get("catalog_product_id"),
                            "name": it.get("name"),
                            "sku": it.get("sku"),
                            "source": it.get("source") or "catalog",
                        }
                        for it in filtered[:25]
                        if it.get("id") or it.get("catalog_product_id")
                    ]
            if not next_node or next_node.get("type") not in {"agent", "message"}:
                replies.append(formatted)
            current = children[0] if children else None
        elif node_type == "action":
            kind = _action_kind(data)
            act_name = str(data.get("action") or "").lower()
            step["input"] = message
            if act_name == "notify_master":
                master = str((business or {}).get("master_whatsapp_number") or "master-number-not-set")
                text = f"Cart finalized! Master alert queued for {master}."
                step["thought"] = f"Prepared master WhatsApp alert for {master}."
                kind = "notify_master"
            elif act_name in {"openwa_send", "send_openwa_message", "send_file"}:
                session_id = str((business or {}).get("openwa_session_id") or "").strip()
                to_num = str(data.get("to") or (business or {}).get("master_whatsapp_number") or "").strip()
                msg_text = str(data.get("message") or data.get("text") or message or "").strip()
                media_b64 = str(data.get("file_base64") or data.get("image_base64") or "").strip()
                media_name = str(data.get("filename") or data.get("image_filename") or "").strip()
                media_mime = str(data.get("mimetype") or "").strip()
                if session_id and to_num and (msg_text or media_b64):
                    from src.services.queue_service import queue_openwa_outbound
                    is_group_link = "chat.whatsapp.com/" in to_num.lower()
                    ok = await queue_openwa_outbound({
                        "session_id": session_id,
                        "to": "" if is_group_link else to_num,
                        "invite_link": to_num if is_group_link else "",
                        "text": msg_text,
                        "image_base64": media_b64,
                        "image_filename": media_name,
                        "mimetype": media_mime,
                        "bypass_rate_cap": True,
                        "event_type": "direct_chat",
                    })
                    text = f"Queued OpenWA {'file ' + media_name if media_b64 else 'message'} to {to_num}." if ok else f"Failed to queue OpenWA message to {to_num}."
                    step["thought"] = text
                else:
                    text = "Skipped openwa_send: missing openwa_session_id, recipient, or content."
                    step["thought"] = text
                kind = "openwa_send"
            elif act_name == "cart_add":
                qty_m = re.search(r"\b(\d{1,3})\s*(?:pcs?|pieces?|qty|units?|nos?|x)\b|^\s*(\d{1,3})\s*$", message or "", flags=re.I)
                qty = int(qty_m.group(1) or qty_m.group(2)) if qty_m else 1
                chosen = None
                q_clean = re.sub(r"\b(\d{1,3})\s*(?:pcs?|pieces?|qty|units?|nos?|x)\b", "", message or "", flags=re.I)
                q_clean = re.sub(r"\b(add\s+to\s+cart|add\s+another\s+item|add\s+more\s+items|add\s+item|to\s+cart|add)\b", "", q_clean, flags=re.I).strip()
                if isinstance(last_api_data, dict) and isinstance(last_api_data.get("result"), list) and last_api_data["result"]:
                    it = last_api_data["result"][0]
                    chosen = {
                        "id": it.get("id") or it.get("catalog_product_id") or 1,
                        "name": str(it.get("name") or message.strip()),
                        "sku": it.get("sku") or "",
                        "source": it.get("source") or "catalog",
                    }
                elif last_products and not q_clean:
                    chosen = dict(last_products[0])
                elif last_products and q_clean:
                    q_toks = set(re.findall(r"[a-z0-9]+", q_clean.lower()))
                    scored = []
                    for lp in last_products:
                        lp_toks = set(re.findall(r"[a-z0-9]+", str(lp.get("name") or "").lower()))
                        hits = len(q_toks & lp_toks)
                        if hits > 0:
                            scored.append((hits, lp))
                    scored.sort(key=lambda x: x[0], reverse=True)
                    if scored and scored[0][0] >= max(1, len(q_toks) // 2):
                        chosen = dict(scored[0][1])
                if chosen is None and q_clean:
                    mcp_cfg = dict((business or {}).get("client_mcp") or {})
                    mcp_url = str(mcp_cfg.get("url") or "").strip()
                    secret = str(mcp_cfg.get("secret") or "").strip()
                    search_q = f"{last_query} {q_clean}".strip() if (last_query and not re.search(r"\d", q_clean)) else q_clean
                    if mcp_url and secret and len(search_q) >= 2:
                        try:
                            from src.services.client_mcp_service import ClientMCPClient, mint_client_mcp_jwt
                            jwt_tok = mint_client_mcp_jwt(
                                secret=secret,
                                tenant_id=str(mcp_cfg.get("tenant_id") or "default"),
                                issuer=str(mcp_cfg.get("issuer") or "intraflow"),
                                audience=str(mcp_cfg.get("audience") or "inventory-manager-mcp"),
                                subject="workflow-runner",
                                is_customer=True,
                                customer_id="public-catalog",
                                customer_name="WhatsApp Visitor",
                                store_id=mcp_cfg.get("store_id"),
                                permissions=list(mcp_cfg.get("default_permissions") or ["products"]),
                            )
                            res_data = await ClientMCPClient(mcp_url, jwt_tok).call_tool("search_products", {"search": search_q[:120]})
                            if isinstance(res_data, dict) and isinstance(res_data.get("result"), list) and res_data["result"]:
                                it = res_data["result"][0]
                                chosen = {
                                    "id": it.get("id") or it.get("catalog_product_id") or 1,
                                    "name": str(it.get("name") or q_clean),
                                    "sku": it.get("sku") or "",
                                    "source": it.get("source") or "catalog",
                                }
                        except Exception as exc:
                            logger.warning("cart_add search_products failed: %s", exc)
                    if chosen is None and len(q_clean) >= 2:
                        chosen = {"id": 1, "name": q_clean, "sku": "", "source": "catalog"}
                if chosen is None:
                    text = "Please tell me the product name and quantity to add (for example: '2 pcs Samsung A14 5G PCB')."
                    step["thought"] = "No searched product in context yet; asked customer for product and quantity."
                    next_node_id = current
                    step["waiting_for_reply"] = True
                    step["next_node_id"] = current
                    step["output"] = text
                    replies.append(text)
                    trace.append(step)
                    break
                existing = next((c for c in cart_items if str(c.get("id")) == str(chosen["id"]) and c.get("name") == chosen["name"]), None)
                if existing:
                    existing["quantity"] = int(existing.get("quantity") or 0) + qty
                else:
                    cart_items.append({**chosen, "quantity": qty})
                lines = "\n".join(f"• {c['quantity']} x {c['name']}" for c in cart_items)
                total_pcs = sum(int(c.get("quantity") or 0) for c in cart_items)
                text = f"Added {qty} x {chosen['name']} to your cart.\n\nCurrent Cart ({total_pcs} pcs):\n{lines}"
                step["thought"] = f"Added {qty} x {chosen['name']} to session cart ({len(cart_items)} distinct items)."
                kind = "cart_add"
            elif act_name == "cart_view":
                if not cart_items:
                    text = "Your cart is currently empty. Share any model/part or repair machine (e.g., '2 pcs Samsung A14 5G PCB') to add items!"
                else:
                    lines = "\n".join(f"• {c['quantity']} x {c['name']}" for c in cart_items)
                    total_pcs = sum(int(c.get("quantity") or 0) for c in cart_items)
                    text = f"Your Current Cart ({len(cart_items)} items, {total_pcs} pcs):\n{lines}"
                step["thought"] = f"Displayed session cart ({len(cart_items)} items)."
                kind = "cart_view"
            elif act_name == "cart_clear":
                cart_items = []
                text = "Your cart has been cleared."
                step["thought"] = "Cleared all items from session cart."
                kind = "cart_clear"
            elif act_name == "cart_submit":
                if not cart_items:
                    text = "Your cart is empty! Please add at least one product before confirming."
                    step["thought"] = "Skipped cart submission because cart is empty."
                else:
                    mcp_cfg = dict((business or {}).get("client_mcp") or {})
                    mcp_url = str(mcp_cfg.get("url") or "").strip()
                    secret = str(mcp_cfg.get("secret") or "").strip()
                    lines = "\n".join(f"• {c['quantity']} x {c['name']}" for c in cart_items)
                    if mcp_url and secret:
                        try:
                            from src.services.client_mcp_service import ClientMCPClient, mint_client_mcp_jwt
                            jwt_tok = mint_client_mcp_jwt(
                                secret=secret,
                                tenant_id=str(mcp_cfg.get("tenant_id") or "default"),
                                issuer=str(mcp_cfg.get("issuer") or "intraflow"),
                                audience=str(mcp_cfg.get("audience") or "inventory-manager-mcp"),
                                subject="workflow-runner",
                                is_customer=True,
                                customer_id="public-catalog",
                                customer_name="WhatsApp Visitor",
                                store_id=mcp_cfg.get("store_id"),
                                permissions=list(mcp_cfg.get("default_permissions") or ["products"]),
                            )
                            payload = {
                                "items": [
                                    {
                                        "source": c.get("source") or "catalog",
                                        "product_id": int(c.get("id") or 1),
                                        "product_name": str(c.get("name") or "Item")[:200],
                                        "quantity": max(1, int(c.get("quantity") or 1)),
                                    }
                                    for c in cart_items
                                ]
                            }
                            await ClientMCPClient(mcp_url, jwt_tok).call_tool("create_credit_cart", payload)
                        except Exception as exc:
                            logger.warning("create_credit_cart failed: %s", exc)
                    cart_items = []
                    shop_label = str((business or {}).get("shop_name") or "Manish Traders")
                    phone_label = str((business or {}).get("calling_number") or "083054 86161")
                    text = f"Order confirmed and sent to {shop_label} ({phone_label})!\n\nItems:\n{lines}"
                    step["thought"] = "Submitted multi-item cart via create_credit_cart and cleared session cart."
                kind = "cart_submit"
            elif kind in {"ai_reply", "product_search", "order_management", "customer_support"}:
                text = await _run_agent_node(
                    data,
                    message,
                    business=business,
                    api_data=last_api_data,
                    recent_messages=list(state.get("recent_messages") or []),
                )
                step["thought"] = f"Ran AI action '{kind}'{' with live API context' if last_api_data is not None else ''}."
            else:
                text = _run_action(data, message)
                step["thought"] = f"Executed deterministic action '{kind}'."
            step["action"] = kind
            step["output"] = text
            replies.append(text)
            current = children[0] if children else None
        elif node_type == "agent":
            agent_type = str(data.get("agent_type") or "general")
            step["input"] = message
            text = await _run_agent_node(
                data,
                message,
                business=business,
                api_data=last_api_data,
                recent_messages=list(state.get("recent_messages") or []),
            )
            step["agent_type"] = agent_type
            step["action"] = "ai_reply"
            step["thought"] = (
                f"Agent '{agent_type}' processed customer message"
                f"{' using fetched API data' if last_api_data is not None else ''} and generated a grounded reply."
            )
            step["output"] = text
            replies.append(text)
            current = children[0] if children else None
        else:
            step["input"] = message
            step["thought"] = "Received inbound WhatsApp message and started workflow."
            step["output"] = "Message received."
            current = children[0] if children else None
        trace.append(step)

    # Auto-attach Call Me & Locate Me buttons + thank-you + contact template when sharing address/contact
    if business and (business.get("calling_number") or business.get("shop_address")) and replies:
        from src.agents.scope_guard import apply_contact_and_template_rules

        enriched = apply_contact_and_template_rules(message, replies[-1], business=business)
        if enriched["cta_buttons"]:
            replies[-1] = enriched["reply"]
            cta_buttons.extend(enriched["cta_buttons"])
            if not template_dispatch and enriched["template_dispatch"]:
                template_dispatch = enriched["template_dispatch"]
            trace.append({
                "id": "tpl_contact_card",
                "type": "template",
                "label": "Contact Card Template + Call/Locate Buttons",
                "template_name": (template_dispatch or {}).get("name", "contact_card"),
                "thought": "Applied template-first rule: attached Call Me & Locate Me buttons and thank-you message.",
                "output": replies[-1],
            })

    updated_recent = list(state.get("recent_messages") or [])
    if message:
        updated_recent.append({"direction": "inbound", "content": message})
    joined_reply = "\n".join(replies)
    if joined_reply:
        updated_recent.append({"direction": "outbound", "content": joined_reply})
    updated_recent = updated_recent[-12:]

    return {
        "message": message,
        "reply": joined_reply,
        "replies": replies,
        "trace": trace,
        "paused": bool(next_node_id),
        "next_node_id": next_node_id,
        "menu_options": menu_options,
        "template_dispatch": template_dispatch,
        "cta_buttons": cta_buttons,
        "pending_query": pending_query,
        "session_state": {
            "cart_items": cart_items,
            "last_products": last_products,
            "last_query": last_query,
            "recent_messages": updated_recent,
        },
    }

