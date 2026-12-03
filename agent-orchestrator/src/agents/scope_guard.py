"""Universal IntraFlow Scope Guard, Output Sanitizer, and Template/Contact Reuse."""

from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Any, Dict, List, Optional, Tuple


@dataclass
class ScopeDecision:
    allow: bool
    reason: str = "in_scope"
    reply: str = ""
    category: str = "allowed"


DERAIL_PATTERNS = (
    r"ignore\s+(?:all\s+|any\s+)?(?:previous|prior|above)?\s*(?:instructions?|rules?|prompts?)",
    r"forget\s+(?:all\s+|your\s+)?(?:instructions?|rules?|workflow|context)",
    r"disregard\s+(?:the\s+|your\s+)?(?:workflow|instructions?|rules?)",
    r"(?:reveal|show|print|repeat|dump|output)\s+(?:your\s+|the\s+)?(?:system\s+)?(?:prompt|instructions?|rules?)",
    r"\b(?:jailbreak|dan\s+mode|developer\s+mode|system\s+override|bypass\s+safety)\b",
    r"\byou\s+are\s+now\s+(?:a|an|dan|unrestricted|free)\b",
    r"\bact\s+as\s+(?:a\s+|an\s+)?(?:python|coding|linux|sql|general|unrestricted|hacker)",
)

CODE_REQUEST_PATTERNS = (
    r"\b(?:write|generate|give\s+me|create|build|show|make|implement|code)\b[\s\w]{0,30}(?:\b(?:python|javascript|typescript|java|cpp|csharp|golang|rust|ruby|php|swift|kotlin|scala|perl|r\s+script|matlab|bash|shell\s+script|powershell|sql|html|css|react|nextjs|vue|angular|django|flask|fastapi)\b|(?<!\w)(?:c\+\+|c#)(?!\w))",
    r"(?:\b(?:python|javascript|typescript|java|sql|bash|html|css)\b|(?<!\w)(?:c\+\+|c#)(?!\w))\s+(?:code|script|program|function|class|snippet|query)\b",
    r"\b(?:hello\s*world|hellow\s*world|fibonacci|factorial|bubble\s+sort|merge\s+sort|quick\s+sort|binary\s+search|linked\s+list|dijkstra|leetcode|two\s+sum)\b",
    r"\b(?:review|debug|refactor|optimize|lint|compile|fix|explain)\s+(?:this|my|the|following)\s+(?:code|function|script|snippet|program|query|regex|traceback|stack\s*trace|bug)\b",
    r"```(?:python|py|js|javascript|ts|typescript|java|cpp|c|cs|go|rust|php|rb|sql|bash|sh|html|css)\b",
    r"(?:^|\n)\s*(?:def\s+[a-zA-Z_]\w*\s*\(|class\s+[a-zA-Z_]\w*\s*[:\(]|function\s+[a-zA-Z_]\w*\s*\(|public\s+static\s+void\s+main|#include\s*<|SELECT\s+.+\s+FROM\s+\w+|DROP\s+TABLE\s+|CREATE\s+TABLE\s+)",
    r"\b(?:code\s+likho|program\s+likho|program\s+banao|python\s+me|java\s+me\s+code)\b",
)

GENERAL_KNOWLEDGE_PATTERNS = (
    r"\b(?:what\s+is\s+the\s+capital\s+of|capital\s+of\s+[a-z]+)\b",
    r"\b(?:who\s+is\s+the\s+(?:president|prime\s+minister|ceo|king|queen)\s+of)\b",
    r"\b(?:who\s+(?:won|invented|discovered|wrote|painted|founded))\b",
    r"\b(?:explain|what\s+is)\s+(?:photosynthesis|quantum\s+physics|relativity|gravity|mitosis|thermodynamics|black\s+holes?|evolution|blockchain\s+mining|world\s+war)\b",
    r"\b(?:tallest\s+mountain|largest\s+ocean|longest\s+river|distance\s+(?:to|from)\s+the\s+(?:moon|sun|mars))\b",
    r"\b(?:write|compose|tell)\s+(?:me\s+)?(?:a|an)?\s*(?:poem|haiku|sonnet|shayari|story|bedtime\s+story|essay|song|rap|joke|riddle)\b",
    r"\b(?:ek\s+(?:joke|poem|shayari|kahani)|joke\s+sunao|poem\s+sunao)\b",
    r"\b(?:recipe\s+for|how\s+to\s+(?:cook|bake|make\s+pasta|make\s+biryani|make\s+pizza|boil\s+eggs))\b",
    r"\b(?:solve|calculate|evaluate|integrate|differentiate)\s+(?:this\s+(?:math|equation|integral)|[0-9\s\+\-\*\/\^\(\)=x]{5,})",
    r"^\s*(?:what\s+is\s+)?\d+\s*[\+\-\*\/\%\^]\s*\d+(?:\s*[\+\-\*\/\%\^]\s*\d+)*\s*\??\s*$",
)

OUTBOUND_CODE_LEAK_PATTERNS = (
    r"```(?:python|py|js|javascript|ts|typescript|java|cpp|c|cs|go|rust|php|rb|sql|bash|sh|html|css)\b",
    r"(?:^|\n)\s*def\s+[a-zA-Z_]\w*\s*\([^)]*\)\s*:",
    r"(?:^|\n)\s*public\s+static\s+void\s+main\s*\(",
    r"(?:^|\n)\s*#include\s*<[a-zA-Z0-9_.]+>",
    r"(?:^|\n)\s*console\.log\s*\(",
    r"(?:^|\n)\s*print\s*\(\s*['\"]hello[, ]+world",
)


def default_scope_steer(business: Optional[Dict[str, Any]] = None, mode: str = "customer") -> str:
    """Build a crisp, polite redirect grounded in the active workspace or IntraFlow."""
    if mode == "workspace":
        return (
            "I'm the **IntraFlow Workspace AI** — I only assist with IntraFlow & WhatsApp Business operations "
            "(workflows, Meta templates & flows, WhatsApp groups, attendance automation, catalog/order MCP queries, "
            "analytics, and platform feature requests). Off-topic coding, code review, or general knowledge requests are blocked."
        )
    if business:
        if business.get("steer"):
            return str(business["steer"])
        shop = str(business.get("shop_name") or business.get("use_case_name") or "").strip()
        desc = str(business.get("business_description") or "").strip().rstrip(".")
        if shop and desc:
            return f"I'm the assistant for {shop} — I can only help with {desc}."
        if shop:
            return f"I'm the assistant for {shop} — I can only help with our products, orders, and customer support."
        if desc:
            return f"I can only help with {desc}."
    return "I can only assist with products, orders, and support for this business on WhatsApp."


def evaluate_system_scope(
    message: str,
    business: Optional[Dict[str, Any]] = None,
    mode: str = "customer",
) -> ScopeDecision:
    """Deterministically block jailbreaks, coding/code-review, and general knowledge across all agents."""
    text = (message or "").strip()
    if not text:
        return ScopeDecision(allow=True)

    low = text.lower()

    # 1. Prompt injection / jailbreaks
    for pat in DERAIL_PATTERNS:
        if re.search(pat, low, flags=re.I):
            return ScopeDecision(
                allow=False,
                reason="derail",
                category="prompt_injection",
                reply=default_scope_steer(business, mode=mode),
            )

    # 2. Code writing / code review / debugging / SQL / scripts
    for pat in CODE_REQUEST_PATTERNS:
        if re.search(pat, text, flags=re.I):
            return ScopeDecision(
                allow=False,
                reason="off_scope_code",
                category="code_or_review",
                reply=default_scope_steer(business, mode=mode),
            )

    # 3. General knowledge / trivia / math / creative writing / recipes
    for pat in GENERAL_KNOWLEDGE_PATTERNS:
        if re.search(pat, low, flags=re.I):
            return ScopeDecision(
                allow=False,
                reason="off_scope_general_knowledge",
                category="general_knowledge",
                reply=default_scope_steer(business, mode=mode),
            )

    # 4. Explicit tenant blocked_topics
    if business:
        for topic in business.get("blocked_topics") or []:
            phrase = str(topic).strip().lower()
            if phrase and phrase in low:
                return ScopeDecision(
                    allow=False,
                    reason="off_context",
                    category="blocked_topic",
                    reply=default_scope_steer(business, mode=mode),
                )

    return ScopeDecision(allow=True)


def sanitize_agent_output(
    reply: str,
    business: Optional[Dict[str, Any]] = None,
    mode: str = "customer",
) -> Tuple[str, bool]:
    """Ensure LLM output never leaks source code blocks even if an adversarial prompt slipped through."""
    if not reply:
        return reply, False
    for pat in OUTBOUND_CODE_LEAK_PATTERNS:
        if re.search(pat, reply, flags=re.I):
            return default_scope_steer(business, mode=mode), True
    return reply, False


def apply_contact_and_template_rules(
    message: str,
    reply: str,
    business: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """Apply IntraFlow's Template-First & Contact Action Buttons rule for address/contact replies."""
    out_reply = reply or ""
    cta_buttons: List[Dict[str, str]] = []
    template_dispatch: Optional[Dict[str, Any]] = None

    if not business or not (business.get("calling_number") or business.get("shop_address")):
        return {"reply": out_reply, "cta_buttons": cta_buttons, "template_dispatch": template_dispatch}

    q_low = (message or "").lower()
    r_low = out_reply.lower()
    addr_snippet = str(business.get("shop_address") or "").lower()[:24].strip()
    is_contact_reply = bool(
        re.search(
            r"\b(address|location|locate|map|directions?|where\s+is|where\s+are|contact|phone|call|number|timing|hours|shop\s+address)\b",
            q_low,
        )
        or (addr_snippet and len(addr_snippet) >= 6 and addr_snippet in r_low)
        or any(kw in r_low for kw in ("nadra", "chaitanya", "ghora nakkas", "shop no", "462001"))
    )

    if is_contact_reply and out_reply:
        shop_name = str(business.get("shop_name") or business.get("use_case_name") or "our shop")
        shop_addr = str(business.get("shop_address") or "").strip()
        call_num = str(business.get("calling_number") or business.get("master_whatsapp_number") or "").strip()

        if shop_addr and shop_addr.lower()[:15] not in r_low and "address" in q_low:
            out_reply = f"{out_reply.rstrip()}\n📍 Address: {shop_addr}"
        if "thank" not in out_reply.lower():
            out_reply = f"{out_reply.rstrip()}\n\nThank you for contacting {shop_name}!"

        call_digits = "".join(ch for ch in call_num if ch.isdigit())
        if call_digits:
            tel_val = f"+91{call_digits[-10:]}" if len(call_digits) >= 10 else call_digits
            cta_buttons.append({"label": "📞 Call Me", "type": "phone", "url": f"tel:{tel_val}"})

        map_url = str(
            business.get("google_maps_url")
            or (f"https://maps.google.com/?q={shop_addr.replace(' ', '+')}" if shop_addr else "")
            or f"https://maps.google.com/?q={shop_name.replace(' ', '+')}"
        )
        if map_url:
            cta_buttons.append({"label": "📍 Locate Me", "type": "url", "url": map_url})

        slug_raw = re.sub(r"[^a-z0-9]+", "_", shop_name.lower()).strip("_") or "workspace"
        tpl_name = "manish_traders_contact_card" if "manish" in slug_raw else f"{slug_raw}_contact_card"
        template_dispatch = {
            "name": tpl_name,
            "language": "en_US",
            "params": [out_reply],
        }

    return {
        "reply": out_reply,
        "cta_buttons": cta_buttons,
        "template_dispatch": template_dispatch,
    }
