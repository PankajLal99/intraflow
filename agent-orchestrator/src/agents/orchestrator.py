"""
Agent Orchestrator - Routes messages to appropriate specialized agents
"""

import logging
from typing import Dict, Any, Optional
from langchain_openai import ChatOpenAI
from langchain_anthropic import ChatAnthropicMessages as ChatAnthropic
from langchain_google_genai import ChatGoogleGenerativeAI
from langchain.prompts import ChatPromptTemplate
from langchain.output_parsers import PydanticOutputParser
from pydantic import BaseModel, Field

from src.config.settings import settings
from src.agents.product_search import ProductSearchAgent
from src.agents.order_management import OrderManagementAgent
from src.agents.customer_support import CustomerSupportAgent
from src.agents.scope_guard import (
    apply_contact_and_template_rules,
    default_scope_steer,
    evaluate_system_scope,
    sanitize_agent_output,
)

logger = logging.getLogger(__name__)


class IntentClassification(BaseModel):
    """Intent classification output"""
    intent: str = Field(description="The classified intent")
    confidence: float = Field(description="Confidence score between 0 and 1")
    agent_type: str = Field(description="The agent type to handle this intent")


class AgentOrchestrator:
    """
    Main orchestrator that classifies intent and routes to appropriate agents
    """
    
    def __init__(self):
        self.llm = self._get_llm()
        self.product_search_agent = ProductSearchAgent(self.llm)
        self.order_management_agent = OrderManagementAgent(self.llm)
        self.customer_support_agent = CustomerSupportAgent(self.llm)
        
        self.parser = PydanticOutputParser(pydantic_object=IntentClassification)
        
        self.intent_classifier_prompt = ChatPromptTemplate.from_messages([
            ("system", """You are an intent classifier for a WhatsApp business assistant.
            
Classify the user's message into one of these categories:
1. product_search - User wants to search for products, get recommendations, or browse catalog
2. order_management - User wants to create order, check order status, track shipment, or cancel order
3. customer_support - User needs help, has questions, complaints, or wants to talk to human

Analyze the message and provide the intent, confidence (0-1), and appropriate agent_type.

{format_instructions}"""),
            ("user", "{message}")
        ])
    
    def _get_llm(self):
        """Get LLM based on configuration"""
        if settings.LLM_PROVIDER == "openai":
            api_key = settings.OPENROUTER_API_KEY or settings.OPENAI_API_KEY
            if not api_key:
                logger.warning(
                    "OPENROUTER_API_KEY is not set. Signup and workflows still run; "
                    "agent replies stay off until a key is added."
                )
                return None
            return ChatOpenAI(
                model=settings.LLM_MODEL,
                temperature=settings.LLM_TEMPERATURE,
                max_tokens=settings.MAX_TOKENS,
                api_key=api_key,
                base_url=settings.OPENROUTER_BASE_URL if settings.OPENROUTER_API_KEY else None,
            )
        elif settings.LLM_PROVIDER == "anthropic":
            if not settings.ANTHROPIC_API_KEY:
                raise ValueError("ANTHROPIC_API_KEY is required for Anthropic provider")
            return ChatAnthropic(
                model=settings.LLM_MODEL,
                temperature=settings.LLM_TEMPERATURE,
                max_tokens=settings.MAX_TOKENS,
                api_key=settings.ANTHROPIC_API_KEY
            )
        elif settings.LLM_PROVIDER == "google":
            if not settings.GOOGLE_API_KEY:
                raise ValueError("GOOGLE_API_KEY is required for Google provider")
            return ChatGoogleGenerativeAI(
                model=settings.LLM_MODEL,
                temperature=settings.LLM_TEMPERATURE,
                max_output_tokens=settings.MAX_TOKENS,
                google_api_key=settings.GOOGLE_API_KEY
            )
        else:
            raise ValueError(f"Unsupported LLM provider: {settings.LLM_PROVIDER}")
    
    async def classify_intent(self, message: str) -> IntentClassification:
        """Classify user intent"""
        try:
            chain = self.intent_classifier_prompt | self.llm | self.parser
            
            result = await chain.ainvoke({
                "message": message,
                "format_instructions": self.parser.get_format_instructions()
            })
            
            logger.info(f"Intent classified: {result.intent} (confidence: {result.confidence})")
            return result
            
        except Exception as e:
            logger.error(f"Intent classification failed: {str(e)}")
            return IntentClassification(
                intent="general_inquiry",
                confidence=0.5,
                agent_type="customer_support"
            )
    
    async def process_message(
        self,
        user_id: str,
        message: str,
        context: Optional[Dict[str, Any]] = None,
        metadata: Optional[Dict[str, Any]] = None
    ) -> Dict[str, Any]:
        """Process incoming message and route to appropriate agent"""
        
        try:
            ctx = dict(context or {})
            business = dict(ctx.get("business") or {})
            raw_msg = message
            if "Customer question:" in message:
                raw_msg = message.split("Customer question:", 1)[1].split("\n", 1)[0].strip()

            guard_mode = str(business.get("parent_guard_mode") or "fast_hybrid").lower()
            scope_check = evaluate_system_scope(raw_msg, business=business, mode="customer")
            if not scope_check.allow and not (guard_mode == "monitor_only" and scope_check.reason == "off_context"):
                return {
                    "success": False,
                    "response": scope_check.reply,
                    "agentType": "parent_guard",
                    "intent": scope_check.reason,
                    "confidence": 1.0,
                    "nextAction": "redirect_to_scope",
                    "metadata": {"blocked": True, "reason": scope_check.reason, "category": scope_check.category},
                }

            explicit_agent = str(ctx.get("agent_type") or "").lower()
            if explicit_agent in ("product_search", "order_management", "customer_support"):
                classification = IntentClassification(
                    intent=explicit_agent,
                    confidence=0.95,
                    agent_type=explicit_agent,
                )
            elif self.llm is None:
                low = raw_msg.lower()
                if any(w in low for w in ("order", "track", "delivery", "cart", "cancel")):
                    classification = IntentClassification(intent="order_management", confidence=0.8, agent_type="order_management")
                elif any(w in low for w in ("price", "stock", "product", "buy", "display", "folder", "battery", "pcb")):
                    classification = IntentClassification(intent="product_search", confidence=0.8, agent_type="product_search")
                else:
                    classification = IntentClassification(intent="customer_support", confidence=0.8, agent_type="customer_support")
            else:
                classification = await self.classify_intent(raw_msg)

            enabled = None
            if isinstance(ctx.get("enabled_agents"), dict):
                enabled = ctx["enabled_agents"]

            agent_type = classification.agent_type
            if agent_type not in ("product_search", "order_management", "customer_support"):
                agent_type = "customer_support"

            def is_on(name: str) -> bool:
                if enabled is None:
                    return True
                return bool(enabled.get(name, True))

            if not is_on(agent_type):
                if agent_type != "customer_support" and is_on("customer_support"):
                    agent_type = "customer_support"
                else:
                    return {
                        "success": False,
                        "response": "That assistant is turned off for this workspace.",
                        "agentType": agent_type,
                        "intent": classification.intent,
                        "confidence": classification.confidence,
                        "nextAction": "await_user_response",
                        "metadata": {"disabled": True},
                    }

            agent_response = None
            
            if agent_type == "product_search":
                agent_response = await self.product_search_agent.process(
                    message, user_id, context
                )
            elif agent_type == "order_management":
                agent_response = await self.order_management_agent.process(
                    message, user_id, context
                )
            else:
                agent_response = await self.customer_support_agent.process(
                    message, user_id, context
                )
            
            clean_reply, outer_sanitized = sanitize_agent_output(
                agent_response or "",
                business=business,
                mode="customer",
            )
            inner_sanitized = (agent_response or "") == default_scope_steer(business, mode="customer")
            was_sanitized = bool(outer_sanitized or inner_sanitized)
            enriched = apply_contact_and_template_rules(raw_msg, clean_reply, business=business)

            return {
                "success": not was_sanitized,
                "response": enriched["reply"],
                "agentType": agent_type,
                "intent": "off_scope_code" if was_sanitized else classification.intent,
                "confidence": classification.confidence,
                "nextAction": "await_user_response",
                "metadata": {
                    "llm_provider": settings.LLM_PROVIDER,
                    "llm_model": settings.LLM_MODEL,
                    "sanitized": was_sanitized,
                    "cta_buttons": enriched["cta_buttons"],
                    "template_dispatch": enriched["template_dispatch"],
                }
            }
            
        except Exception as e:
            logger.error(f"Error in orchestrator: {str(e)}", exc_info=True)
            return {
                "success": False,
                "response": "I apologize, but I'm having trouble processing your request. Please try again.",
                "agentType": "error",
                "intent": "error",
                "confidence": 0.0,
                "metadata": {"error": str(e)}
            }
