"""
Customer Support Agent - Grounded in workspace business context, templates, conversation history, and strict scope guard.
"""

import logging
from typing import Any, Dict, Optional

from langchain.prompts import ChatPromptTemplate

from src.agents.base import BaseIntraFlowAgent
from src.agents.scope_guard import evaluate_system_scope, sanitize_agent_output

logger = logging.getLogger(__name__)


class CustomerSupportAgent(BaseIntraFlowAgent):
    """Agent for handling customer support, shop info, and escalations strictly within workspace scope."""

    agent_id = "customer_support"
    name = "Customer Support Agent"
    description = "Answers business FAQs, shop address/contact queries, and support issues."
    skill_names = ["template-first-replies", "meta-openapi-messaging"]

    def __init__(self, llm):
        self.llm = llm
        self.prompt = ChatPromptTemplate.from_messages([
            (
                "system",
                "You are the WhatsApp Customer Support Assistant for {shop_name}.\n"
                "{business_context}\n"
                "STRICT GUARDRAILS (NON-NEGOTIABLE):\n"
                "- NEVER write code, review/debug code, output programming snippets, or answer general knowledge, math, trivia, history, science, poems, jokes, or recipes.\n"
                "- ONLY answer questions relevant to {shop_name}, its products, orders, store location/timings, or support.\n"
                "- If a user asks anything unrelated to {shop_name}, politely decline in 1 sentence and offer help with {shop_name}.\n"
                "- Keep replies warm, empathetic, and concise (1-3 short sentences).\n"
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

        shop_name = str(business.get("shop_name") or business.get("use_case_name") or "our business")
        biz_lines = []
        for k, label in (
            ("business_description", "Business"),
            ("shop_address", "Address"),
            ("calling_number", "Phone"),
            ("google_maps_url", "Maps"),
            ("categories", "Categories"),
            ("brands", "Brands"),
        ):
            if business.get(k):
                biz_lines.append(f"{label}: {business[k]}")
        business_context = "\n".join(biz_lines) if biz_lines else "Customer support assistant for this workspace."

        recent = list(ctx.get("recent_messages") or [])[-6:]
        history_context = (
            "Recent Conversation:\n" + "\n".join(f"- {m.get('role', 'user')}: {m.get('content', '')[:160]}" for m in recent)
            if recent
            else ""
        )

        if self.llm is None:
            if business.get("shop_address"):
                return f"Welcome to {shop_name}! Visit us at {business['shop_address']} or tell us how we can help with your order."
            return f"Welcome to {shop_name}! How can I help you with our products or your order today?"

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
            logger.error("Customer support agent error: %s", exc)
            return f"Thank you for reaching out to {shop_name}. How can we assist you today?"

    async def run(self, state: Dict[str, Any]) -> Dict[str, Any]:
        reply = await self.process(
            str(state.get("message") or ""),
            str(state.get("user_id") or "whatsapp"),
            state.get("context"),
        )
        return {**state, "response": reply}
