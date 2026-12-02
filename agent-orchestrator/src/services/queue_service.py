"""
Redis queue service for async message processing
"""

import logging
import json
import asyncio
from typing import Dict, Any
from redis import asyncio as aioredis
from src.config.settings import settings
from prometheus_client import Counter, Histogram

logger = logging.getLogger(__name__)

redis_client: aioredis.Redis = None

message_queue_counter = Counter(
    'message_queue_total',
    'Total messages queued',
    ['status']
)

message_processing_time = Histogram(
    'message_processing_seconds',
    'Message processing time'
)


async def get_redis() -> aioredis.Redis:
    """Get Redis client"""
    global redis_client
    if redis_client is None:
        redis_client = await aioredis.from_url(
            settings.REDIS_URL,
            encoding="utf-8",
            decode_responses=True
        )
    return redis_client


async def close_redis():
    """Close Redis connection"""
    global redis_client
    if redis_client:
        await redis_client.close()
        redis_client = None


async def queue_message(message: Dict[str, Any]) -> bool:
    """
    Queue a message for async processing
    
    Args:
        message: Message dictionary containing message data
        
    Returns:
        True if queued successfully
    """
    try:
        redis = await get_redis()
        
        message_json = json.dumps(message)
        
        await redis.lpush(settings.REDIS_QUEUE_NAME, message_json)
        
        message_queue_counter.labels(status="queued").inc()
        
        logger.info(f"Message queued: {message['message_id']}")
        
        return True
        
    except Exception as e:
        logger.error(f"Error queuing message: {str(e)}", exc_info=True)
        message_queue_counter.labels(status="error").inc()
        return False


async def _persist_whatsapp_turn(
    session,
    tenant_id,
    session_id: str,
    from_number: str,
    message_id: str,
    inbound_body: str,
    outbound_body: str,
    workflow_id=None,
    workflow_name: str = "",
    blocked: bool = False,
    trace: list | None = None,
    execution_status: str = "completed",
    outbound_messages: list[str] | None = None,
    from_name: str = "",
    next_node_id: str | None = None,
) -> tuple[str, str | None]:
    """Persist contact, conversation, messages, and optional workflow execution."""
    import uuid
    from datetime import datetime
    from sqlalchemy import select, and_
    from src.database.models import (
        User,
        Conversation,
        ConversationStatus,
        Message,
        WorkflowExecution,
    )

    contact_res = await session.execute(
        select(User).where(and_(User.tenant_id == tenant_id, User.whatsapp_id == from_number))
    )
    contact = contact_res.scalar_one_or_none()
    if contact is None:
        scoped_id = f"{from_number}#{str(tenant_id)[:8]}"
        contact_res = await session.execute(
            select(User).where(and_(User.tenant_id == tenant_id, User.whatsapp_id == scoped_id))
        )
        contact = contact_res.scalar_one_or_none()
    clean_name = (from_name or "").strip()
    if contact is None:
        global_existing = (
            await session.execute(select(User).where(User.whatsapp_id == from_number))
        ).scalar_one_or_none()
        whatsapp_id = f"{from_number}#{str(tenant_id)[:8]}" if global_existing else from_number
        phone = from_number.split("@")[0] if "@" in from_number else from_number
        contact = User(
            tenant_id=tenant_id,
            whatsapp_id=whatsapp_id,
            phone_number=phone,
            name=clean_name or phone,
        )
        session.add(contact)
        await session.flush()
    elif clean_name and (
        not contact.name
        or contact.name == "WhatsApp contact"
        or contact.name == contact.phone_number
        or contact.name == contact.whatsapp_id
    ):
        contact.name = clean_name

    conv_res = await session.execute(
        select(Conversation)
        .where(
            and_(
                Conversation.tenant_id == tenant_id,
                Conversation.user_id == contact.id,
                Conversation.session_id == session_id,
                Conversation.status == ConversationStatus.ACTIVE,
            )
        )
        .order_by(Conversation.started_at.desc())
    )
    conversation = conv_res.scalars().first()
    if conversation is None:
        conversation = Conversation(
            tenant_id=tenant_id,
            user_id=contact.id,
            session_id=session_id,
            status=ConversationStatus.ACTIVE,
            message_count=0,
            extra_metadata={
                "workflow": workflow_name,
                "blocked": blocked,
                "source": "whatsapp",
                "pending_node_id": next_node_id,
                "pending_workflow_id": str(workflow_id) if (next_node_id and workflow_id) else None,
            },
        )
        session.add(conversation)
        await session.flush()
    else:
        meta = dict(conversation.extra_metadata or {})
        if workflow_name:
            meta["workflow"] = workflow_name
        meta["blocked"] = blocked
        meta["pending_node_id"] = next_node_id
        meta["pending_workflow_id"] = str(workflow_id) if (next_node_id and workflow_id) else None
        conversation.extra_metadata = meta

    session.add(
        Message(
            tenant_id=tenant_id,
            conversation_id=conversation.id,
            message_id=message_id or f"in-{uuid.uuid4()}",
            direction="inbound",
            content=inbound_body,
        )
    )
    conversation.message_count = (conversation.message_count or 0) + 1

    to_store = [m for m in (outbound_messages or []) if m] or ([outbound_body] if outbound_body else [])
    for msg_text in to_store:
        session.add(
            Message(
                tenant_id=tenant_id,
                conversation_id=conversation.id,
                message_id=f"out-{uuid.uuid4()}",
                direction="outbound",
                content=msg_text,
            )
        )
        conversation.message_count = (conversation.message_count or 0) + 1

    execution_id = None
    if workflow_id is not None:
        execution = WorkflowExecution(
            tenant_id=tenant_id,
            workflow_id=workflow_id,
            conversation_id=conversation.id,
            context={"message": inbound_body, "reply": outbound_body, "from": from_number},
            execution_log=trace or [],
            status=execution_status,
            completed_at=datetime.utcnow(),
        )
        session.add(execution)
        await session.flush()
        execution_id = str(execution.id)

    await session.commit()
    return str(conversation.id), execution_id


async def execute_inbound_message(
    message_data: Dict[str, Any],
    skip_openwa: bool = False,
) -> Dict[str, Any]:
    """
    Execute the full inbound WhatsApp message pipeline and return structured outcome.
    """
    from src.services.session_service import SessionService
    from src.services.openwa_client import OpenWAClient
    from src.agents.parent_agent import ParentAgent, ParentAgentConfig
    from src.agents.catalog import enabled_map
    from src.agents.orchestrator import AgentOrchestrator
    from src.database.connection import async_session_maker
    from src.database.models import Tenant
    from src.services.workflow_service import WorkflowService
    from src.workflow.runner import run_workflow_async, select_workflow_for_message
    from uuid import UUID

    message_id = message_data.get("message_id") or "sim-msg"
    session_id = message_data.get("session_id") or "default"
    from_number = message_data.get("from") or "unknown"
    from_name = str(message_data.get("from_name") or "").strip()
    body = message_data.get("body", "")

    logger.info(f"Processing message {message_id} from {from_number}")

    tenant_id = message_data.get("tenant_id")
    if not tenant_id:
        session_service = SessionService()
        tenant_id = await session_service.get_tenant_by_session(session_id)

    if not tenant_id:
        logger.error(f"No tenant found for session {session_id}")
        message_queue_counter.labels(status="no_tenant").inc()
        return {"status": "no_tenant", "blocked": False, "reply": "", "trace": []}

    tenant = None
    workflow = None
    active_workflows: list = []
    business: Dict[str, Any] = {}
    pending_node_id: str | None = None
    pending_workflow_id: str | None = None
    async with async_session_maker() as session:
        from sqlalchemy import select, and_
        from src.database.models import User, Conversation, ConversationStatus

        tenant = await session.get(Tenant, UUID(str(tenant_id)))
        if tenant and tenant.context:
            business = dict(tenant.context)
        rows = await WorkflowService().list_active_workflows(session, UUID(str(tenant_id)))
        active_workflows = [
            {
                "id": w.id,
                "definition": w.definition,
                "name": w.name,
                "description": w.description or "",
            }
            for w in rows
        ]
        # Check if this conversation is waiting for a reply on a paused workflow node
        contact_row = (
            await session.execute(
                select(User).where(and_(User.tenant_id == UUID(str(tenant_id)), User.whatsapp_id == from_number))
            )
        ).scalar_one_or_none()
        if contact_row is not None:
            conv_row = (
                (
                    await session.execute(
                        select(Conversation)
                        .where(
                            and_(
                                Conversation.tenant_id == UUID(str(tenant_id)),
                                Conversation.user_id == contact_row.id,
                                Conversation.session_id == session_id,
                                Conversation.status == ConversationStatus.ACTIVE,
                            )
                        )
                        .order_by(Conversation.started_at.desc())
                    )
                )
                .scalars()
                .first()
            )
            if conv_row and conv_row.extra_metadata:
                pending_node_id = conv_row.extra_metadata.get("pending_node_id")
                pending_workflow_id = conv_row.extra_metadata.get("pending_workflow_id")

    import re as _re

    def _is_greeting(text: str) -> bool:
        cleaned = _re.sub(r"[^a-z\s]", "", (text or "").lower()).strip()
        return cleaned in {
            "hi", "hii", "hiii", "hello", "helo", "hey", "heyy", "hola",
            "namaste", "good morning", "good afternoon", "good evening", "start", "menu",
        }

    is_greeting_turn = bool(active_workflows and not pending_node_id and _is_greeting(body))
    if active_workflows and not is_greeting_turn:
        if pending_node_id and pending_workflow_id:
            workflow = next((w for w in active_workflows if str(w["id"]) == str(pending_workflow_id)), None)
        if workflow is None:
            pending_node_id = None
            workflow = await select_workflow_for_message(active_workflows, body, business=business)

    config = ParentAgentConfig(
        enable_safety_check=True,
        enable_content_filter=True,
        enable_context_check=True,
        enable_rate_limiting=True,
        business_description=business.get("business_description") or "",
        allowed_topics=business.get("allowed_topics") or [],
        blocked_topics=business.get("blocked_topics") or [],
    )
    parent_agent = ParentAgent(config=config)

    supervision_result = await parent_agent.supervise(
        message=body,
        context={
            "user_id": from_number,
            "session_id": session_id,
            "tenant_id": str(tenant_id),
            "definition": workflow["definition"] if workflow else None,
            "workflow_name": workflow["name"] if workflow else "",
            "workflow_description": workflow["description"] if workflow else "",
            "business": business or None,
        },
    )

    reply = ""
    replies_list: list[str] = []
    trace: list = []
    blocked = False
    reason = supervision_result.reason or ""
    buttons = None
    menu_options: list[str] = []
    next_node_id: str | None = None
    template_dispatch: Dict[str, Any] | None = None
    execution_status = "completed"

    if is_greeting_turn:
        base_greeting = "Hi! 👋 Welcome to IntraFlow. How can I help you today?"
        menu_options = ["Track Order", "Product & Stock", "Customer Support", "Share Feedback"]
        numbered = "\n".join(f"{i + 1}. {opt}" for i, opt in enumerate(menu_options))
        reply = f"{base_greeting}\n\n{numbered}"
        replies_list = [base_greeting]
        persisted_replies = [reply]
        trace = [
            {
                "id": "greet_1",
                "type": "trigger",
                "label": "Incoming Greeting",
                "input": body,
                "thought": "Detected greeting without specific intent; asking how we can help before selecting a workflow.",
                "output": "Greeting received.",
            },
            {
                "id": "greet_2",
                "type": "menu",
                "label": "Ask How to Help",
                "input": body,
                "thought": "Sent greeting + available options and waiting for customer intent to select the matching workflow.",
                "options": menu_options,
                "waiting_for_reply": True,
                "output": reply,
            },
        ]
        message_queue_counter.labels(status="success").inc()
    elif not supervision_result.allow:
        logger.warning(f"Message blocked by Parent Agent: {supervision_result.reason}")
        blocked = True
        execution_status = "blocked"
        reply = supervision_result.message or ""
        if reply:
            replies_list = [reply]
        message_queue_counter.labels(status="blocked").inc()
    elif workflow:
        outcome = await run_workflow_async(
            workflow["definition"],
            body,
            business=business,
            start_node_id=pending_node_id,
        )
        replies_list = [r for r in (outcome.get("replies") or []) if r]
        reply = outcome.get("reply") or ("Thanks, I have that." if not replies_list else "\n".join(replies_list))
        if not replies_list and reply:
            replies_list = [reply]
        trace = outcome.get("trace") or []
        next_node_id = outcome.get("next_node_id")
        menu_options = outcome.get("menu_options") or []
        template_dispatch = outcome.get("template_dispatch")
        message_queue_counter.labels(status="success").inc()
    else:
        orchestrator = AgentOrchestrator()
        result = await orchestrator.process_message(
            user_id=from_number,
            message=body,
            context={
                "session_id": session_id,
                "tenant_id": str(tenant_id),
                "enabled_agents": enabled_map(business),
                "business": business,
            },
        )
        reply = result.get("response") or ""
        if reply:
            replies_list = [reply]
        buttons = result.get("buttons")
        message_queue_counter.labels(status="processed").inc()

    openwa_sent = False
    if replies_list and not skip_openwa:
        try:
            if message_data.get("provider") == "meta":
                from src.services.meta_whatsapp_client import MetaWhatsAppClient

                meta_client = MetaWhatsAppClient()
                for idx, chunk in enumerate(replies_list):
                    if idx > 0:
                        await asyncio.sleep(0.25)
                    if template_dispatch and idx == len(replies_list) - 1:
                        try:
                            await meta_client.send_template_message(
                                to=from_number,
                                template_name=template_dispatch["name"],
                                language_code=template_dispatch.get("language") or "en_US",
                                body_params=template_dispatch.get("params") or None,
                                phone_number_id=message_data.get("phone_number_id") or None,
                            )
                            continue
                        except Exception as tpl_exc:
                            logger.info("Meta template send fallback to text: %s", tpl_exc)
                    if menu_options and idx == len(replies_list) - 1:
                        await meta_client.send_interactive_menu(
                            to=from_number,
                            body_text=chunk,
                            options=menu_options,
                            phone_number_id=message_data.get("phone_number_id") or None,
                        )
                    else:
                        await meta_client.send_text_message(
                            to=from_number,
                            text=chunk,
                            phone_number_id=message_data.get("phone_number_id") or None,
                        )
                openwa_sent = True
            else:
                openwa = OpenWAClient()
                if buttons:
                    await openwa.send_button_message(
                        session_id=session_id,
                        to=from_number,
                        text=reply,
                        buttons=buttons,
                    )
                else:
                    for idx, chunk in enumerate(replies_list):
                        if idx > 0:
                            await asyncio.sleep(0.25)
                        await openwa.send_text_message(
                            session_id=session_id,
                            to=from_number,
                            text=chunk,
                        )
                openwa_sent = True
        except Exception as send_exc:
            logger.warning(f"WhatsApp send skipped/failed for {session_id}: {send_exc}")

    conversation_id = None
    execution_id = None
    if tenant is not None:
        async with async_session_maker() as session:
            conversation_id, execution_id = await _persist_whatsapp_turn(
                session=session,
                tenant_id=tenant.id,
                session_id=session_id,
                from_number=from_number,
                message_id=message_id,
                inbound_body=body,
                outbound_body=reply,
                workflow_id=workflow["id"] if workflow else None,
                workflow_name=workflow["name"] if workflow else "",
                blocked=blocked,
                trace=trace,
                execution_status=execution_status,
                outbound_messages=persisted_replies if is_greeting_turn else replies_list,
                from_name=from_name,
                next_node_id=next_node_id,
            )

    logger.info(f"Message {message_id} processed (blocked={blocked}, openwa_sent={openwa_sent})")
    return {
        "status": "blocked" if blocked else "processed",
        "blocked": blocked,
        "reason": reason,
        "reply": reply,
        "replies": replies_list,
        "trace": trace,
        "workflow_id": str(workflow["id"]) if workflow else None,
        "workflow_name": workflow["name"] if workflow else None,
        "conversation_id": conversation_id,
        "execution_id": execution_id,
        "openwa_sent": openwa_sent,
    }


async def process_message(message_data: Dict[str, Any]):
    """
    Process a message from the queue
    """
    try:
        await execute_inbound_message(message_data, skip_openwa=False)
    except Exception as e:
        logger.error(f"Error processing message {message_data.get('message_id')}: {str(e)}", exc_info=True)
        message_queue_counter.labels(status="error").inc()


async def start_worker():
    """
    Start the message queue worker
    
    This continuously polls Redis for new messages and processes them
    """
    logger.info("Starting message queue worker")
    redis = await get_redis()
    
    while True:
        try:
            result = await redis.brpop(settings.REDIS_QUEUE_NAME, timeout=1)
            
            if result:
                queue_name, message_json = result
                message_data = json.loads(message_json)
                
                with message_processing_time.time():
                    await process_message(message_data)
            
            await asyncio.sleep(0.1)
            
        except Exception as e:
            logger.error(f"Worker error: {str(e)}", exc_info=True)
            await asyncio.sleep(1)
