"""
Product Search Agent - Grounded in workspace catalog, Client MCP, conversation history, and strict scope guard.
"""

import json
import logging
from typing import Any, Dict, List, Optional

from langchain.prompts import ChatPromptTemplate

from src.agents.base import BaseIntraFlowAgent
from src.agents.scope_guard import evaluate_system_scope, sanitize_agent_output

logger = logging.getLogger(__name__)


class ProductSearchAgent(BaseIntraFlowAgent):
    """Agent for handling product search and catalog inquiries within tenant scope."""

    agent_id = "product_search"
    name = "Product Search Agent"
    description = "Searches workspace catalog / Client MCP inventory and answers stock & price inquiries."
    skill_names = ["template-first-replies", "intraflow-agentic-builder"]

    def __init__(self, llm):
        self.llm = llm
        self.prompt = ChatPromptTemplate.from_messages([
            (
                "system",
                "You are the WhatsApp Product Search Assistant for {shop_name}.\n"
                "{business_context}\n"
                "STRICT GUARDRAILS (NON-NEGOTIABLE):\n"
                "- NEVER write code, review/debug code, output programming snippets, or answer general knowledge, math, trivia, poems, jokes, or recipes.\n"
                "- ONLY answer product, stock, pricing, category, or catalog questions for {shop_name}.\n"
                "- Keep replies concise (1-3 short sentences).\n"
                "- Use ONLY the Live Catalog / Business Context below; never invent prices or unlisted products.\n"
                "{catalog_context}\n"
                "{history_context}",
            ),
            ("user", "{message}"),
        ])

    async def _fetch_mcp_products(self, query: str, business: Dict[str, Any]) -> List[Dict[str, Any]]:
        mcp_cfg = dict(business.get("client_mcp") or {})
        mcp_url = str(mcp_cfg.get("url") or "").strip()
        secret = str(mcp_cfg.get("secret") or "").strip()
        if not (mcp_url and secret):
            return []
        try:
            from src.services.client_mcp_service import ClientMCPClient, mint_client_mcp_jwt

            tok = mint_client_mcp_jwt(
                secret=secret,
                tenant_id=str(mcp_cfg.get("tenant_id") or "default"),
                issuer=str(mcp_cfg.get("issuer") or "intraflow"),
                audience=str(mcp_cfg.get("audience") or "inventory-manager-mcp"),
                subject="product-search-agent",
                is_customer=True,
                customer_id="whatsapp-customer",
                customer_name="Customer",
                store_id=mcp_cfg.get("store_id"),
                permissions=list(mcp_cfg.get("default_permissions") or ["products"]),
            )
            res = await ClientMCPClient(mcp_url, tok, timeout=8.0).call_tool(
                "search_products",
                {"search": query.strip()[:100] or "a", "limit": 12},
            )
            if isinstance(res, dict) and isinstance(res.get("result"), list):
                return [it for it in res["result"] if isinstance(it, dict)][:12]
        except Exception as exc:
            logger.warning("ProductSearchAgent MCP lookup skipped: %s", exc)
        return []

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

        shop_name = str(business.get("shop_name") or business.get("use_case_name") or "this store")
        biz_lines = []
        for k, label in (
            ("business_description", "About"),
            ("categories", "Categories"),
            ("brands", "Brands"),
            ("city", "City"),
        ):
            if business.get(k):
                biz_lines.append(f"{label}: {business[k]}")
        business_context = "\n".join(biz_lines) if biz_lines else "E-commerce product catalog assistant."

        live_items = list(ctx.get("live_items") or [])
        if not live_items and "Live API/MCP data" not in message and business.get("client_mcp"):
            live_items = await self._fetch_mcp_products(raw_msg, business)

        if live_items:
            compact = [
                {k: it.get(k) for k in ("name", "sku", "available_quantity", "selling_price") if it.get(k) is not None}
                for it in live_items[:12]
            ]
            catalog_context = f"Live Catalog Matches: {json.dumps(compact, ensure_ascii=False)}"
        elif business:
            catalog_context = "If exact stock/price is not provided in the message, ask the customer for the specific model or part name."
        else:
            catalog_context = "Ask what product or category they are looking for and guide them to place an order."

        recent = list(ctx.get("recent_messages") or [])[-6:]
        history_context = (
            "Recent Conversation:\n" + "\n".join(f"- {m.get('role', 'user')}: {m.get('content', '')[:160]}" for m in recent)
            if recent
            else ""
        )

        if self.llm is None:
            if live_items:
                top = ", ".join(f"{it.get('name')} (₹{it.get('selling_price', 'N/A')})" for it in live_items[:3])
                return f"Available at {shop_name}: {top}. Would you like to add any to your cart?"
            return f"Welcome to {shop_name}! Tell me the model or product name you are looking for."

        try:
            chain = self.prompt | self.llm
            result = await chain.ainvoke({
                "shop_name": shop_name,
                "business_context": business_context,
                "catalog_context": catalog_context,
                "history_context": history_context,
                "message": message,
            })
            response = result.content if hasattr(result, "content") else str(result)
            clean, _ = sanitize_agent_output(response, business=business, mode="customer")
            return clean
        except Exception as exc:
            logger.error("Product search agent error: %s", exc)
            return f"I can help you check products at {shop_name}. Which model or item are you looking for?"

    async def run(self, state: Dict[str, Any]) -> Dict[str, Any]:
        reply = await self.process(
            str(state.get("message") or ""),
            str(state.get("user_id") or "whatsapp"),
            state.get("context"),
        )
        return {**state, "response": reply}
