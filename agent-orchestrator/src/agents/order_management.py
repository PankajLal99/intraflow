"""
Order Management Agent - Grounded in workspace context, conversation memory, and strict scope guard.
"""

import logging
from typing import Any, Dict, Optional

from langchain.prompts import ChatPromptTemplate

from src.agents.base import BaseIntraFlowAgent
from src.agents.scope_guard import evaluate_system_scope, sanitize_agent_output

logger = logging.getLogger(__name__)


class OrderManagementAgent(BaseIntraFlowAgent):
    """Agent for handling order creation, cart confirmation, and tracking within tenant scope."""

    agent_id = "order_management"
    name = "Order Management Agent"
    description = "Handles order creation, status lookups, and cart/delivery inquiries."
    skill_names = ["template-first-replies", "intraflow-agentic-builder"]

    def __init__(self, llm):
        self.llm = llm
        self.prompt = ChatPromptTemplate.from_messages([
            (
                "system",
                "You are the WhatsApp Order Management Assistant for {shop_name}.\n"
                "{business_context}\n"
                "STRICT GUARDRAILS (NON-NEGOTIABLE):\n"
                "- NEVER write code, review/debug code, output programming snippets, or answer general knowledge, math, trivia, poems, jokes, or recipes.\n"
                "- ONLY help with placing orders, checking order/delivery status, cart updates, cancellations, or returns for {shop_name}.\n"
                "- Keep replies concise (1-3 short sentences). If the customer wants to track an order and hasn't shared an Order ID, ask for their Order ID.\n"
                "{history_context}",
            ),
            ("user", "{message}"),
        ])

    async def process(
        self,
        message: str,
        user_id: str,
        context: Optional[Dict[str, Any]] = None,
    ) -> str:
        ctx = context or {}
        business = dict(ctx.get("business") or {})

        raw_msg = message
        if "Customer question:" in message:
            raw_msg = message.split("Customer question:", 1)[1].split("\n", 1)[0].strip()

        decision = evaluate_system_scope(raw_msg, business=business, mode="customer")
        if not decision.allow:
            return decision.reply

        shop_name = str(business.get("shop_name") or business.get("use_case_name") or "our store")
        biz_lines = []
        for k, label in (
            ("business_description", "About"),
            ("shop_address", "Shop Address"),
            ("calling_number", "Support Number"),
        ):
            if business.get(k):
                biz_lines.append(f"{label}: {business[k]}")
        business_context = "\n".join(biz_lines) if biz_lines else "WhatsApp order & delivery assistant."

        recent = list(ctx.get("recent_messages") or [])[-6:]
        history_context = (
            "Recent Conversation:\n" + "\n".join(f"- {m.get('role', 'user')}: {m.get('content', '')[:160]}" for m in recent)
            if recent
            else ""
        )

        if self.llm is None:
            return f"I can help with your {shop_name} order. Please share your Order ID or the items and quantity you'd like to order."

        try:
            chain = self.prompt | self.llm
            result = await chain.ainvoke({
                "shop_name": shop_name,
                "business_context": business_context,
                "history_context": history_context,
                "message": message,
            })
            response = result.content if hasattr(result, "content") else str(result)
            clean, _ = sanitize_agent_output(response, business=business, mode="customer")
            return clean
        except Exception as exc:
            logger.error("Order management agent error: %s", exc)
            return f"I can help with your {shop_name} order. Please share your Order ID or item details."

    async def run(self, state: Dict[str, Any]) -> Dict[str, Any]:
        reply = await self.process(
            str(state.get("message") or ""),
            str(state.get("user_id") or "whatsapp"),
            state.get("context"),
        )
        return {**state, "response": reply}
