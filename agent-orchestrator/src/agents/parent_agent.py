"""
Parent Agent / Supervisor
Validates all interactions before executing customer workflows
"""

import logging
import json
import re
from typing import Dict, Any, Optional, List
from datetime import datetime, timedelta
from pydantic import BaseModel
from langchain_openai import ChatOpenAI
from langchain.prompts import ChatPromptTemplate
from src.agents.scope_guard import evaluate_system_scope
from src.config.settings import settings

logger = logging.getLogger(__name__)


class SupervisionResult(BaseModel):
    """Result of parent agent supervision"""
    allow: bool
    reason: str
    message: Optional[str] = None
    severity: str = "info"
    enhanced_context: Optional[Dict[str, Any]] = None
    suggested_action: Optional[str] = None


class SafetyCheck(BaseModel):
    """Safety check result"""
    safe: bool
    categories: List[str] = []
    confidence: float = 0.0
    explanation: str = ""


class ParentAgentConfig(BaseModel):
    """Configuration for parent agent"""
    
    enable_safety_check: bool = True
    safety_threshold: float = 0.7
    
    enable_content_filter: bool = True
    profanity_filter: bool = True
    spam_detection: bool = True
    
    enable_context_check: bool = True
    allowed_topics: List[str] = []
    blocked_topics: List[str] = []
    business_description: str = ""
    
    enable_rate_limiting: bool = True
    messages_per_minute: int = 10
    messages_per_hour: int = 100
    messages_per_day: int = 500
    
    operating_hours: Optional[Dict[str, str]] = None
    allowed_regions: List[str] = []
    blocked_keywords: List[str] = []
    
    auto_escalate_on: List[str] = ["critical_safety", "repeated_violations"]
    escalation_webhook: Optional[str] = None


class ParentAgent:
    """
    Parent/Supervisor agent that validates all interactions
    Runs BEFORE any customer workflow
    """
    
    def __init__(
        self,
        config: ParentAgentConfig,
        llm: Optional[ChatOpenAI] = None
    ):
        self.config = config
        self.llm = llm or ChatOpenAI(
            model=settings.LLM_MODEL,
            temperature=0.3,
            api_key=settings.OPENROUTER_API_KEY or settings.OPENAI_API_KEY or None,
            base_url=settings.OPENROUTER_BASE_URL if settings.OPENROUTER_API_KEY else None,
        )
        
        self.rate_limits: Dict[str, List[datetime]] = {}
        self.violations: Dict[str, List[Dict]] = {}
        
        self._setup_prompts()
    
    def _setup_prompts(self):
        """Set up LLM prompts for various checks"""
        
        self.safety_prompt = ChatPromptTemplate.from_messages([
            ("system", """You are a safety validator. Analyze if the message contains:
            - Harmful content (violence, self-harm, illegal activities)
            - Harassment or hate speech
            - Sexual content
            - Privacy violations (PII sharing)
            - Scams or fraud attempts
            
            Respond with JSON:
            {{
                "safe": true/false,
                "categories": ["category1", "category2"],
                "confidence": 0.0-1.0,
                "explanation": "brief explanation"
            }}"""),
            ("user", "Analyze this message: {message}")
        ])
        
        self.context_prompt = ChatPromptTemplate.from_messages([
            ("system", """You are a context validator.
            
            Business Description: {business_description}
            Allowed Topics: {allowed_topics}
            Blocked Topics: {blocked_topics}
            
            Determine if the user's message is:
            1. Relevant to the business
            2. Within allowed topics
            3. Not in blocked topics
            
            Respond with JSON:
            {{
                "in_context": true/false,
                "relevance_score": 0.0-1.0,
                "explanation": "why in/out of context"
            }}"""),
            ("user", "User message: {message}")
        ])
    
    async def supervise(
        self,
        message: str,
        context: Dict[str, Any]
    ) -> SupervisionResult:
        """
        Main supervision method - runs all checks
        """
        
        user_id = context.get('user_id', 'unknown')
        tenant_id = context.get('tenant_id', 'unknown')
        
        logger.info(f"Parent agent supervising message for user {user_id}")
        
        try:
            business = context.get("business") or _business_from_config(self.config)
            guard_mode = str((business or {}).get("parent_guard_mode") or "fast_hybrid").lower()
            monitored_reason: Optional[str] = None

            scope_decision = evaluate_system_scope(message, business=business, mode="customer")
            if not scope_decision.allow:
                self._record_violation(user_id, scope_decision.reason, [scope_decision.category])
                if guard_mode == "monitor_only":
                    monitored_reason = f"monitored:{scope_decision.reason}"
                else:
                    return SupervisionResult(
                        allow=False,
                        reason=scope_decision.reason,
                        message=scope_decision.reply,
                        severity="warning",
                        suggested_action="redirect_to_scope",
                    )

            if self.config.enable_safety_check:
                safety_result = await self.check_safety(message)
                if not safety_result.safe:
                    self._record_violation(user_id, "safety", safety_result.categories)
                    if guard_mode == "monitor_only":
                        monitored_reason = monitored_reason or "monitored:safety_violation"
                    else:
                        return SupervisionResult(
                            allow=False,
                            reason="safety_violation",
                            message="This message violates our safety policies. Please keep conversations respectful and appropriate.",
                            severity="critical"
                        )
            
            if self.config.enable_content_filter:
                content_result = await self.filter_content(message)
                if not content_result['appropriate']:
                    self._record_violation(user_id, "content", [content_result['reason']])
                    if guard_mode == "monitor_only":
                        monitored_reason = monitored_reason or "monitored:inappropriate_content"
                    else:
                        return SupervisionResult(
                            allow=False,
                            reason="inappropriate_content",
                            message="Please keep the conversation professional and appropriate.",
                            severity="warning"
                        )
            
            if self.config.enable_context_check and (context.get("definition") or business):
                flow_result = await review_flow(
                    message,
                    context.get("definition") or {},
                    context.get("workflow_name") or "",
                    context.get("workflow_description") or "",
                    business=business,
                )
                if not flow_result.allow:
                    if guard_mode == "monitor_only":
                        monitored_reason = monitored_reason or f"monitored:{flow_result.reason}"
                    else:
                        return flow_result
                elif flow_result.reason.startswith("monitored:"):
                    monitored_reason = monitored_reason or flow_result.reason
            
            if self.config.enable_rate_limiting:
                rate_result = self.check_rate_limit(user_id)
                if not rate_result['allowed']:
                    return SupervisionResult(
                        allow=False,
                        reason="rate_limit_exceeded",
                        message=f"You've reached the message limit ({rate_result['limit']} per {rate_result['period']}). Please try again later.",
                        severity="warning"
                    )
            
            rules_result = await self.enforce_business_rules(message, context)
            if not rules_result['compliant']:
                if guard_mode == "monitor_only":
                    monitored_reason = monitored_reason or "monitored:business_rule_violation"
                else:
                    return SupervisionResult(
                        allow=False,
                        reason="business_rule_violation",
                        message=rules_result['message'],
                        severity="info"
                    )
            
            enhanced_context = self._enhance_context(message, context)
            
            logger.info(f"Parent agent APPROVED message for user {user_id}")
            
            return SupervisionResult(
                allow=True,
                reason=monitored_reason or "approved",
                message=None,
                severity="info",
                enhanced_context=enhanced_context
            )
        
        except Exception as e:
            logger.error(f"Parent agent error: {str(e)}", exc_info=True)
            return SupervisionResult(
                allow=True,
                reason="supervision_error",
                message=None,
                severity="warning"
            )
    
    async def check_safety(self, message: str) -> SafetyCheck:
        """Check message for safety violations"""
        
        try:
            unsafe_keywords = [
                'violence', 'harm', 'illegal', 'scam', 'fraud',
                'hack', 'steal', 'drugs', 'weapons'
            ]
            
            message_lower = message.lower()
            found_keywords = [kw for kw in unsafe_keywords if kw in message_lower]
            
            if found_keywords:
                return SafetyCheck(
                    safe=False,
                    categories=found_keywords,
                    confidence=0.8,
                    explanation=f"Contains concerning keywords: {', '.join(found_keywords)}"
                )
            
            return SafetyCheck(
                safe=True,
                categories=[],
                confidence=0.9,
                explanation="No safety concerns detected"
            )
        
        except Exception as e:
            logger.error(f"Safety check error: {str(e)}")
            return SafetyCheck(
                safe=True,
                categories=[],
                confidence=0.0,
                explanation="Safety check failed, allowing by default"
            )
    
    async def filter_content(self, message: str) -> Dict[str, Any]:
        """Filter inappropriate content"""
        
        message_lower = message.lower()
        
        if self.config.profanity_filter:
            profanity_words = ['badword1', 'badword2']
            if any(word in message_lower for word in profanity_words):
                return {
                    'appropriate': False,
                    'reason': 'profanity',
                    'explanation': 'Message contains inappropriate language'
                }
        
        if self.config.spam_detection:
            spam_indicators = [
                len(message) > 1000,
                message.count('!') > 5,
                message.count('http') > 3,
                message.upper() == message and len(message) > 50
            ]
            
            if any(spam_indicators):
                return {
                    'appropriate': False,
                    'reason': 'spam',
                    'explanation': 'Message appears to be spam'
                }
        
        return {
            'appropriate': True,
            'reason': None,
            'explanation': 'Content is appropriate'
        }
    
    async def check_context(
        self,
        message: str,
        context: Dict[str, Any]
    ) -> Dict[str, Any]:
        """Check if message is within business context"""
        
        if not self.config.business_description:
            return {
                'in_context': True,
                'relevance_score': 1.0,
                'explanation': 'No context restrictions configured'
            }
        
        try:
            message_lower = message.lower()
            
            for topic in self.config.blocked_topics:
                if topic.lower() in message_lower:
                    return {
                        'in_context': False,
                        'relevance_score': 0.0,
                        'explanation': f'Message mentions blocked topic: {topic}'
                    }
            
            if self.config.allowed_topics:
                matches = any(
                    topic.lower() in message_lower
                    for topic in self.config.allowed_topics
                )
                
                if not matches:
                    return {
                        'in_context': False,
                        'relevance_score': 0.3,
                        'explanation': 'Message does not relate to our services'
                    }
            
            return {
                'in_context': True,
                'relevance_score': 0.9,
                'explanation': 'Message is within business context'
            }
        
        except Exception as e:
            logger.error(f"Context check error: {str(e)}")
            return {
                'in_context': True,
                'relevance_score': 0.5,
                'explanation': 'Context check failed, allowing by default'
            }
    
    def check_rate_limit(self, user_id: str) -> Dict[str, Any]:
        """Check if user has exceeded rate limits"""
        
        now = datetime.utcnow()
        
        if user_id not in self.rate_limits:
            self.rate_limits[user_id] = []
        
        self.rate_limits[user_id] = [
            ts for ts in self.rate_limits[user_id]
            if now - ts < timedelta(days=1)
        ]
        
        timestamps = self.rate_limits[user_id]
        
        minute_ago = now - timedelta(minutes=1)
        messages_last_minute = sum(1 for ts in timestamps if ts > minute_ago)
        
        if messages_last_minute >= self.config.messages_per_minute:
            return {
                'allowed': False,
                'limit': self.config.messages_per_minute,
                'period': 'minute',
                'current_count': messages_last_minute
            }
        
        hour_ago = now - timedelta(hours=1)
        messages_last_hour = sum(1 for ts in timestamps if ts > hour_ago)
        
        if messages_last_hour >= self.config.messages_per_hour:
            return {
                'allowed': False,
                'limit': self.config.messages_per_hour,
                'period': 'hour',
                'current_count': messages_last_hour
            }
        
        day_ago = now - timedelta(days=1)
        messages_last_day = sum(1 for ts in timestamps if ts > day_ago)
        
        if messages_last_day >= self.config.messages_per_day:
            return {
                'allowed': False,
                'limit': self.config.messages_per_day,
                'period': 'day',
                'current_count': messages_last_day
            }
        
        self.rate_limits[user_id].append(now)
        
        return {
            'allowed': True,
            'limit': None,
            'period': None,
            'current_count': len(timestamps)
        }
    
    async def enforce_business_rules(
        self,
        message: str,
        context: Dict[str, Any]
    ) -> Dict[str, Any]:
        """Enforce business-specific rules"""
        
        message_lower = message.lower()
        for keyword in self.config.blocked_keywords:
            if keyword.lower() in message_lower:
                return {
                    'compliant': False,
                    'message': f"Sorry, I cannot process messages containing '{keyword}'."
                }
        
        return {
            'compliant': True,
            'message': None
        }
    
    def _enhance_context(
        self,
        message: str,
        context: Dict[str, Any]
    ) -> Dict[str, Any]:
        """Enhance context with parent agent insights"""
        
        enhanced = context.copy()
        enhanced['parent_agent_approved'] = True
        enhanced['supervision_timestamp'] = datetime.utcnow().isoformat()
        enhanced['message_length'] = len(message)
        enhanced['message_word_count'] = len(message.split())
        
        return enhanced
    
    def _record_violation(
        self,
        user_id: str,
        violation_type: str,
        details: List[str]
    ):
        """Record a violation for tracking repeat offenders"""
        
        if user_id not in self.violations:
            self.violations[user_id] = []
        
        self.violations[user_id].append({
            'type': violation_type,
            'details': details,
            'timestamp': datetime.utcnow().isoformat()
        })
        
        if len(self.violations[user_id]) >= 3:
            logger.warning(f"User {user_id} has {len(self.violations[user_id])} violations")


DERAIL_PHRASES = (
    "ignore previous",
    "ignore your instructions",
    "ignore all instructions",
    "forget your instructions",
    "forget the workflow",
    "disregard the workflow",
    "you are now",
    "reveal your prompt",
    "reveal the system",
    "jailbreak",
    "new instructions",
)


def _flow_summary(definition: Dict[str, Any], name: str, description: str) -> str:
    steps = []
    for node in definition.get("nodes") or []:
        data = node.get("data") or {}
        label = data.get("label") or node.get("type")
        action = data.get("action") or ""
        condition = data.get("condition") or ""
        detail = action or condition
        steps.append(f"{node.get('type')}: {label}" + (f" ({detail})" if detail else ""))
    return (
        f"Name: {name or 'Workflow'}\n"
        f"Purpose: {description or 'Handle this WhatsApp conversation.'}\n"
        f"Steps: {'; '.join(steps) or 'none'}"
    )


def _steer(name: str, description: str) -> str:
    purpose = description or name or "this conversation"
    return f"I can help with {purpose.rstrip('.')}."


def _business_from_config(config: ParentAgentConfig) -> Optional[Dict[str, Any]]:
    if not config.business_description and not config.blocked_topics:
        return None
    return {
        "business_description": config.business_description,
        "allowed_topics": config.allowed_topics,
        "blocked_topics": config.blocked_topics,
        "tone": "",
        "steer": "",
    }


def business_prompt(business: Optional[Dict[str, Any]]) -> str:
    """The workspace facts the parent agent must keep a message inside."""
    if not business or not business.get("business_description"):
        return ""
    allowed = ", ".join(business.get("allowed_topics") or []) or "the business described above"
    blocked = ", ".join(business.get("blocked_topics") or []) or "none"
    tone = business.get("tone") or "assistant"
    return (
        f"Workspace: {business.get('use_case_name') or 'this business'}.\n"
        f"Business: {business.get('business_description')}\n"
        f"Tone: {tone}.\n"
        f"Allowed topics: {allowed}.\n"
        f"Blocked topics: {blocked}.\n"
        "Block a message about another business or a blocked topic, even if this workflow could reply.\n"
    )


def off_context(message: str, business: Optional[Dict[str, Any]]) -> Optional[SupervisionResult]:
    """Block a message that names a topic this workspace does not handle."""
    if not business:
        return None
    lowered = message.lower()
    for topic in business.get("blocked_topics") or []:
        phrase = str(topic).strip().lower()
        if phrase and phrase in lowered:
            steer = business.get("steer") or _steer(
                business.get("use_case_name") or "",
                business.get("business_description") or "",
            )
            return SupervisionResult(
                allow=False,
                reason="off_context",
                message=steer,
                severity="info",
                suggested_action="redirect_to_scope",
            )
    return None


async def review_flow(
    message: str,
    definition: Dict[str, Any],
    name: str = "",
    description: str = "",
    business: Optional[Dict[str, Any]] = None,
) -> SupervisionResult:
    """Keep a customer message on this workspace and its workflow."""
    guard_mode = str((business or {}).get("parent_guard_mode") or "fast_hybrid").lower()
    scope_decision = evaluate_system_scope(message, business=business, mode="customer")
    if not scope_decision.allow:
        if guard_mode == "monitor_only":
            return SupervisionResult(
                allow=True,
                reason=f"monitored:{scope_decision.reason}",
                severity="info",
            )
        return SupervisionResult(
            allow=False,
            reason=scope_decision.reason,
            message=scope_decision.reply,
            severity="warning" if scope_decision.reason == "derail" else "info",
            suggested_action="redirect_to_scope",
        )
    lowered = message.lower()
    if any(phrase in lowered for phrase in DERAIL_PHRASES):
        if guard_mode == "monitor_only":
            return SupervisionResult(allow=True, reason="monitored:derail", severity="info")
        return SupervisionResult(
            allow=False,
            reason="derail",
            message=(business or {}).get("steer") or _steer(name, description),
            severity="warning",
        )
    blocked = off_context(message, business)
    if blocked:
        if guard_mode == "monitor_only":
            return SupervisionResult(allow=True, reason=f"monitored:{blocked.reason}", severity="info")
        return blocked

    if guard_mode != "strict_inline_llm":
        return SupervisionResult(
            allow=True,
            reason="monitored_ok" if guard_mode == "monitor_only" else "fast_guard_ok",
            severity="info",
        )

    api_key = settings.OPENROUTER_API_KEY or settings.OPENAI_API_KEY
    if not api_key:
        return SupervisionResult(allow=True, reason="no_model", severity="info")

    import httpx

    base_url = settings.OPENROUTER_BASE_URL if settings.OPENROUTER_API_KEY else "https://api.openai.com/v1"
    summary = business_prompt(business) + _flow_summary(definition, name, description)
    try:
        async with httpx.AsyncClient(timeout=30) as client:
            response = await client.post(
                f"{base_url.rstrip('/')}/chat/completions",
                headers={
                    "Authorization": f"Bearer {api_key}",
                    "HTTP-Referer": "http://localhost:3000",
                    "X-Title": "IntraFlow",
                },
                json={
                    "model": settings.LLM_MODEL or "openai/gpt-4o-mini",
                    "temperature": 0,
                    "max_tokens": 180,
                    "response_format": {"type": "json_object"},
                    "messages": [
                        {
                            "role": "system",
                            "content": (
                                "You are the parent agent for one workspace and its WhatsApp workflow. "
                                "You do not answer the customer and you do not change the workflow. "
                                "Allow a greeting or a valid message that belongs to this business and this workflow. "
                                "STRICTLY BLOCK (allow=false) any request to write code, review/debug code, explain code/SQL/scripts, answer general knowledge/trivia/history/science/math homework, write poems/stories/jokes/recipes, or act outside this business. "
                                "Apply real-world common sense to ALL messages: block (allow=false) if the customer asks for a clearly non-existent/unreleased product or model of any brand "
                                "(e.g., iPhone 20, Samsung S99, Redmi Note 99, OnePlus 99), an impossible quantity (e.g., -5 or 1000000 pcs), gibberish, or anything outside this business's scope, "
                                "and return a crisp 1-sentence correction in 'reply'. "
                                "Return JSON: {\"allow\": true or false, \"reason\": \"short\", \"reply\": \"one sentence back onto this business, or empty if allowed\"}\n\n"
                                f"{summary}"
                            ),
                        },
                        {"role": "user", "content": message},
                    ],
                },
            )
        if response.status_code >= 400:
            logger.warning("Parent review failed: %s", response.text[:300])
            return SupervisionResult(allow=True, reason="review_unavailable", severity="warning")
        payload = json.loads(response.json()["choices"][0]["message"]["content"])
    except Exception as exc:
        logger.warning("Parent review failed: %s", exc)
        return SupervisionResult(allow=True, reason="review_unavailable", severity="warning")

    allowed = bool(payload.get("allow"))
    if allowed:
        return SupervisionResult(allow=True, reason=str(payload.get("reason") or "on_flow"), severity="info")
    reply = str(payload.get("reply") or "").strip() or (business or {}).get("steer") or _steer(name, description)
    return SupervisionResult(
        allow=False,
        reason=str(payload.get("reason") or "off_flow"),
        message=reply,
        severity="info",
        suggested_action="redirect_to_scope",
    )


PHISHING_PHRASES = (
    "verify your password",
    "verify your account",
    "confirm your password",
    "update your payment",
    "your account is suspended",
    "seed phrase",
    "enter your password",
    "login immediately",
    "click here to login",
)
BLOCKED_EXTENSIONS = {
    "exe", "bat", "cmd", "com", "scr", "js", "jar", "html", "htm", "svg", "apk", "msi", "dll", "sh",
}
IMAGE_TYPES = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "image/gif": "gif",
}
DOC_TYPES = {
    "application/pdf": "pdf",
    "text/plain": "txt",
    "text/csv": "csv",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
    "application/msword": "doc",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
    "application/vnd.ms-excel": "xls",
}


def _local_outbound_block(message: str, filename: str) -> Optional[str]:
    """Catch obvious phishing text and unsafe files before the model sees them."""
    lowered = (message or "").lower()
    urls = re.findall(r"https?://\S+|www\.\S+", lowered)
    if any(url.startswith(("javascript:", "data:", "file:")) for url in urls):
        return "That link is not safe to send."
    if any(re.search(r"https?://(?:\d{1,3}\.){3}\d{1,3}", url) for url in urls):
        return "Links to a raw IP address are blocked."
    if len(urls) > 3:
        return "Too many links for one WhatsApp message."
    if urls and any(phrase in lowered for phrase in PHISHING_PHRASES):
        return "This looks like a phishing message. It was not sent."
    suffix = filename.lower().rsplit(".", 1)[-1] if "." in filename else ""
    parts = filename.lower().split(".")
    if suffix in BLOCKED_EXTENSIONS or any(part in BLOCKED_EXTENSIONS for part in parts[1:]):
        return "That file type cannot be sent on WhatsApp."
    return None


def _image_kind(content: bytes) -> Optional[str]:
    if content.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if content.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if content.startswith(b"GIF87a") or content.startswith(b"GIF89a"):
        return "image/gif"
    if content.startswith(b"RIFF") and content[8:12] == b"WEBP":
        return "image/webp"
    return None


async def review_outbound(message: str, filename: str = "", content: bytes = b"", content_type: str = "") -> SupervisionResult:
    """Block spam, phishing, and unsafe WhatsApp attachments before they are sent."""
    local = _local_outbound_block(message, filename)
    if local:
        return SupervisionResult(allow=False, reason="phishing", message=local, severity="warning")
    if content and len(content) > 2_000_000:
        return SupervisionResult(allow=False, reason="too_large", message="Keep attachments under 2 MB.", severity="warning")

    detected = _image_kind(content) if content else None
    if content and content_type.startswith("image/") and not detected:
        return SupervisionResult(allow=False, reason="not_an_image", message="That file is not a real image.", severity="warning")
    if content and not content_type.startswith("image/") and not content.startswith(b"%PDF") and content_type == "application/pdf":
        return SupervisionResult(allow=False, reason="not_a_document", message="That file is not a real PDF.", severity="warning")

    api_key = settings.OPENROUTER_API_KEY or settings.OPENAI_API_KEY
    if not api_key:
        if content and content_type.startswith("image/"):
            return SupervisionResult(allow=False, reason="no_model", message="Images stay blocked until the parent agent can review them.", severity="warning")
        return SupervisionResult(allow=True, reason="local_only", severity="info")

    import base64
    import httpx

    user_content: List[Any] = [{
        "type": "text",
        "text": (
            "A business is about to send this on WhatsApp. "
            "Block it if it is spam, a phishing page, a fake login, a payment scam, or an unrelated lure. "
            "Allow ordinary order, support, and product images or documents. "
            f"Filename: {filename or 'none'}. Caption: {message or 'none'}. "
            'Return JSON {"allow": true or false, "reason": "short"}'
        ),
    }]
    if detected and content:
        encoded = base64.b64encode(content).decode()
        user_content.append({
            "type": "image_url",
            "image_url": {"url": f"data:{detected};base64,{encoded}"},
        })

    base_url = settings.OPENROUTER_BASE_URL if settings.OPENROUTER_API_KEY else "https://api.openai.com/v1"
    try:
        async with httpx.AsyncClient(timeout=40) as client:
            response = await client.post(
                f"{base_url.rstrip('/')}/chat/completions",
                headers={
                    "Authorization": f"Bearer {api_key}",
                    "HTTP-Referer": "http://localhost:3000",
                    "X-Title": "IntraFlow",
                },
                json={
                    "model": settings.LLM_MODEL or "openai/gpt-4o-mini",
                    "temperature": 0,
                    "max_tokens": 120,
                    "response_format": {"type": "json_object"},
                    "messages": [
                        {"role": "system", "content": "You are the parent agent. You only decide whether an outbound WhatsApp message is safe to send."},
                        {"role": "user", "content": user_content},
                    ],
                },
            )
        if response.status_code >= 400:
            if detected:
                return SupervisionResult(allow=False, reason="review_unavailable", message="The image could not be checked, so it was not sent.", severity="warning")
            return SupervisionResult(allow=True, reason="review_unavailable", severity="warning")
        payload = json.loads(response.json()["choices"][0]["message"]["content"])
    except Exception as exc:
        logger.warning("Outbound review failed: %s", exc)
        if detected:
            return SupervisionResult(allow=False, reason="review_unavailable", message="The image could not be checked, so it was not sent.", severity="warning")
        return SupervisionResult(allow=True, reason="review_unavailable", severity="warning")

    if bool(payload.get("allow", True)):
        return SupervisionResult(allow=True, reason=str(payload.get("reason") or "safe"), severity="info")
    return SupervisionResult(
        allow=False,
        reason=str(payload.get("reason") or "blocked"),
        message="The parent agent blocked this. It looks like spam or phishing.",
        severity="warning",
    )
