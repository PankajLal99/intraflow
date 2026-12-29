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
redis_client_loop = None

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
    global redis_client, redis_client_loop
    loop = asyncio.get_running_loop()
    if redis_client is None or redis_client_loop is not loop:
        redis_client = await aioredis.from_url(
            settings.REDIS_URL,
            encoding="utf-8",
            decode_responses=True
        )
        redis_client_loop = loop
    return redis_client


async def close_redis():
    """Close Redis connection"""
    global redis_client, redis_client_loop
    if redis_client:
        await redis_client.close()
        redis_client = None
        redis_client_loop = None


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


def _auto_tag_conversation(
    existing_tags: list[str] | None,
    inbound_body: str,
    outbound_body: str,
    session_state: Dict[str, Any] | None = None,
    trace: list | None = None,
) -> list[str]:
    """Accumulate multi-tag labels (Lead, Potential Buyer, category, brand) onto a conversation."""
    import re
    from src.workflow.runner import _detect_part_category

    tags = [str(t).strip() for t in (existing_tags or []) if str(t).strip()]
    seen = {t.lower() for t in tags}

    def _add(tag: str) -> None:
        clean = tag.strip()
        if clean and clean.lower() not in seen:
            seen.add(clean.lower())
            tags.append(clean)

    q = (inbound_body or "").lower()
    r = (outbound_body or "").lower()
    combined = f"{q} {r}"
    state = session_state or {}
    cart_items = list(state.get("cart_items") or [])
    trace_actions = {str(s.get("action") or "").lower() for s in (trace or []) if isinstance(s, dict)}
    trace_tools = {str(s.get("tool_name") or "").lower() for s in (trace or []) if isinstance(s, dict)}

    # 1. Funnel / intent tags
    if (
        "search_products" in trace_tools
        or re.search(r"\b(display|folder|screen|pcb|frame|battery|ringer|charging|flex|machine|oca|separator|microscope|smd|price|stock|available|parts?)\b", q)
    ):
        _add("Lead")

    if (
        cart_items
        or "cart_add" in trace_actions
        or re.search(r"\b(add\s+to\s+cart|build\s*/?\s*view\s*cart|price|quote|bulk|order|buy|purchase|how\s+much|cost)\b", q)
        or re.search(r"\b\d+\s*(pcs?|pieces?|qty|units?)\b", q)
    ):
        _add("Lead")
        _add("Potential Buyer")

    if "cart_submit" in trace_actions or "order confirmed" in r:
        _add("Confirmed Order")

    if re.search(r"\b(address|location|locate|map|directions?|nadra|chaitanya|ghora\s*nakkas|shop\s+address|call|contact)\b", q):
        _add("Shop Visit / Contact")

    if "handoff" in trace_actions or re.search(r"\b(broken|damaged|defective|refund|return|replace|warranty|complaint)\b", q):
        _add("Support / Warranty")

    # 2. Category-wise tags
    part_cat = _detect_part_category(inbound_body)
    if part_cat:
        _add(part_cat)
    if re.search(r"\b(machine|oca|separator|microscope|smd|rework|soldering|blower|repair\s+machines?)\b", q):
        _add("Repair Machines")

    # 3. Brand tags
    brand_patterns = [
        ("Apple iPhone", r"\b(apple|iphone)\b"),
        ("Samsung", r"\bsamsung\b"),
        ("Xiaomi / Redmi", r"\b(xiaomi|redmi|mi)\b"),
        ("Vivo", r"\bvivo\b"),
        ("Oppo", r"\boppo\b"),
        ("Realme", r"\brealme\b"),
        ("OnePlus", r"\boneplus\b"),
        ("Motorola", r"\b(moto|motorola)\b"),
        ("Poco", r"\bpoco\b"),
    ]
    for label, pat in brand_patterns:
        if re.search(pat, combined):
            _add(label)

    return tags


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
    cta_buttons: list[dict] | None = None,
    menu_options: list[str] | None = None,
    pending_query: str | None = None,
    session_state: Dict[str, Any] | None = None,
    reason: str = "",
    flagged: bool = False,
    test_mode: bool = False,
) -> tuple[str, str | None]:
    """Persist contact, conversation, messages, and optional workflow execution."""
    from src.config.settings import settings
    if not settings.STORE_WHATSAPP_CHATS and not test_mode and not flagged:
        return "", None
    import uuid
    from datetime import datetime
    from sqlalchemy import select, and_
    from sqlalchemy.orm.attributes import flag_modified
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
        auto_tags = _auto_tag_conversation([], inbound_body, outbound_body, session_state=session_state, trace=trace)
        conversation = Conversation(
            tenant_id=tenant_id,
            user_id=contact.id,
            session_id=session_id,
            status=ConversationStatus.ACTIVE,
            message_count=0,
            extra_metadata={
                "workflow": workflow_name,
                "blocked": blocked,
                "reason": reason,
                "flagged": bool(flagged or blocked),
                "flag_reason": reason if (flagged or blocked) else "",
                "flagged_at": datetime.utcnow().isoformat() if (flagged or blocked) else None,
                "flagged_resolved": False,
                "source": "whatsapp",
                "test_mode": test_mode,
                "tags": auto_tags,
                "pending_node_id": next_node_id,
                "pending_workflow_id": str(workflow_id) if (next_node_id and workflow_id) else None,
                "pending_query": pending_query if next_node_id else None,
                **({"cart_items": session_state.get("cart_items", []), "last_products": session_state.get("last_products", []), "last_query": session_state.get("last_query", "")} if session_state else {}),
            },
        )
        session.add(conversation)
        await session.flush()
    else:
        meta = dict(conversation.extra_metadata or {})
        if workflow_name:
            meta["workflow"] = workflow_name
        meta["blocked"] = blocked
        if reason:
            meta["reason"] = reason
        if flagged or blocked:
            meta["flagged"] = True
            meta["flag_reason"] = reason or "flagged_turn"
            meta["flagged_at"] = datetime.utcnow().isoformat()
            meta["flagged_resolved"] = False
        meta["tags"] = _auto_tag_conversation(
            meta.get("tags") or [],
            inbound_body,
            outbound_body,
            session_state=session_state,
            trace=trace,
        )
        meta["pending_node_id"] = next_node_id
        meta["pending_workflow_id"] = str(workflow_id) if (next_node_id and workflow_id) else None
        meta["pending_query"] = pending_query if next_node_id else None
        if session_state is not None:
            meta["cart_items"] = session_state.get("cart_items", [])
            meta["last_products"] = session_state.get("last_products", [])
            meta["last_query"] = session_state.get("last_query", "")
        if test_mode:
            meta["test_mode"] = True
            meta["source"] = "test"
        conversation.extra_metadata = meta
        flag_modified(conversation, "extra_metadata")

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
    for idx, msg_text in enumerate(to_store):
        extra: Dict[str, Any] = {}
        if idx == len(to_store) - 1:
            if cta_buttons:
                extra = {"buttons": cta_buttons}
            elif menu_options:
                extra = {"buttons": [{"label": opt, "type": "reply"} for opt in menu_options]}
        session.add(
            Message(
                tenant_id=tenant_id,
                conversation_id=conversation.id,
                message_id=f"out-{uuid.uuid4()}",
                direction="outbound",
                content=msg_text,
                extra_metadata=extra,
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
    prev_pending_query: str | None = None
    prev_session_state: Dict[str, Any] = {}
    async with async_session_maker() as session:
        from sqlalchemy import select, and_
        from src.database.models import User, Conversation, ConversationStatus, Message

        tenant = await session.get(Tenant, UUID(str(tenant_id)))
        if tenant and tenant.context:
            business = dict(tenant.context)
        if not message_data.get("test_mode"):
            from src.billing.usage_limits import require_monthly_message_capacity
            await require_monthly_message_capacity(session, UUID(str(tenant_id)))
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
        if contact_row is None:
            scoped_id = f"{from_number}#{str(tenant_id)[:8]}"
            contact_row = (
                await session.execute(
                    select(User).where(and_(User.tenant_id == UUID(str(tenant_id)), User.whatsapp_id == scoped_id))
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
            recent_messages: list[dict] = []
            if conv_row:
                msg_rows = (
                    await session.execute(
                        select(Message)
                        .where(Message.conversation_id == conv_row.id)
                        .order_by(Message.created_at.desc())
                        .limit(6)
                    )
                ).scalars().all()
                recent_messages = [
                    {
                        "role": "user" if m.direction == "inbound" else "assistant",
                        "content": m.content,
                    }
                    for m in reversed(list(msg_rows))
                ]
            if conv_row and conv_row.extra_metadata:
                pending_node_id = conv_row.extra_metadata.get("pending_node_id")
                pending_workflow_id = conv_row.extra_metadata.get("pending_workflow_id")
                prev_pending_query = conv_row.extra_metadata.get("pending_query")
                prev_session_state = {
                    "cart_items": list(conv_row.extra_metadata.get("cart_items") or []),
                    "last_products": list(conv_row.extra_metadata.get("last_products") or []),
                    "last_query": str(conv_row.extra_metadata.get("last_query") or ""),
                    "recent_messages": recent_messages,
                }
            elif recent_messages:
                prev_session_state = {"recent_messages": recent_messages}

    # Explicit WhatsApp Group Opt-In / Opt-Out via Join Link (works even when general AI auto-reply is paused)
    import re as _join_re

    join_match = _join_re.match(
        r"^\s*(join|leave)\s+(?:(attendance)(?:\s*\(([a-zA-Z0-9_\-]+)\))?|group\s+([a-zA-Z0-9_\-]+))",
        body or "",
        flags=_join_re.I,
    )
    if join_match and tenant is not None:
        action_verb = join_match.group(1).lower()
        is_att_kw = bool(join_match.group(2))
        explicit_id = (join_match.group(3) or join_match.group(4) or "").strip().lower()
        sender_digits = _join_re.sub(r"\D", "", from_number.split("@")[0])
        if len(sender_digits) == 10 and sender_digits[0] in "6789":
            sender_digits = f"91{sender_digits}"

        matched_rule = None
        async with async_session_maker() as session:
            from sqlalchemy.orm.attributes import flag_modified

            t_row = await session.get(Tenant, tenant.id)
            t_ctx = dict((t_row.context if t_row else None) or {})
            automations = list(t_ctx.get("group_automations") or [])
            for rule in automations:
                rid = str(rule.get("id") or "").strip().lower()
                rgid = str(rule.get("group_id") or "").strip().lower()
                evs = [str(x).lower() for x in (rule.get("events") or [rule.get("event") or ""])]
                if explicit_id and explicit_id in {rid, rgid}:
                    matched_rule = rule
                    break
                if is_att_kw and any("attendance" in ev for ev in evs):
                    matched_rule = rule
                    break

            if matched_rule is None and is_att_kw:
                new_id = "att-" + str(tenant.id)[:4]
                matched_rule = {
                    "id": new_id,
                    "group_id": f"local-group-{new_id}",
                    "group_name": f"{t_row.name if t_row else 'Workspace'} — Staff Attendance",
                    "description": "Automated Staff Attendance Check-In & Check-Out",
                    "invite_link": "",
                    "phones": [],
                    "events": ["attendance_checkin", "attendance_checkout"],
                    "event": "attendance_checkin_checkout",
                    "enabled": True,
                }
                automations.insert(0, matched_rule)

            if matched_rule is not None and 10 <= len(sender_digits) <= 15:
                existing_phones = [
                    _join_re.sub(r"\D", "", str(p))
                    for p in (matched_rule.get("phones") or [])
                    if str(p).strip()
                ]
                if action_verb == "join":
                    if sender_digits not in existing_phones:
                        existing_phones.append(sender_digits)
                    matched_rule["phones"] = existing_phones
                    confirm_reply = (
                        f"✅ Joined *{matched_rule.get('group_name', 'Attendance Group')}*!\n"
                        f"Your WhatsApp (+{sender_digits}) will now receive live updates here.\n"
                        f"Reply *LEAVE GROUP {matched_rule.get('id')}* anytime to stop."
                    )
                else:
                    matched_rule["phones"] = [p for p in existing_phones if p != sender_digits]
                    confirm_reply = (
                        f"👋 Removed +{sender_digits} from *{matched_rule.get('group_name', 'Attendance Group')}*."
                    )

                t_ctx["group_automations"] = automations
                if t_row is not None:
                    t_row.context = t_ctx
                    flag_modified(t_row, "context")

                openwa_sent = False
                if not skip_openwa and message_data.get("provider") == "meta":
                    try:
                        from src.services.meta_whatsapp_client import MetaWhatsAppClient

                        await MetaWhatsAppClient.from_business(t_ctx).send_text_message(
                            to=from_number,
                            text=confirm_reply,
                            phone_number_id=message_data.get("phone_number_id") or None,
                        )
                        openwa_sent = True
                    except Exception as send_exc:
                        logger.warning("Group join confirmation send failed: %s", send_exc)

                conv_id, exec_id = await _persist_whatsapp_turn(
                    session=session,
                    tenant_id=tenant.id,
                    session_id=session_id,
                    from_number=from_number,
                    message_id=message_id,
                    inbound_body=body,
                    outbound_body=confirm_reply,
                    workflow_id=None,
                    workflow_name=f"Group {action_verb.title()} ({matched_rule.get('group_name', 'Group')})",
                    blocked=False,
                    trace=[],
                    execution_status="completed",
                    outbound_messages=[confirm_reply],
                    from_name=from_name,
                    reason=f"group_{action_verb}",
                    flagged=False,
                    test_mode=bool(message_data.get("test_mode")),
                )
                return {
                    "status": f"group_{action_verb}ed",
                    "blocked": False,
                    "reason": f"group_{action_verb}",
                    "reply": confirm_reply,
                    "replies": [confirm_reply],
                    "group_id": matched_rule.get("id"),
                    "group_name": matched_rule.get("group_name"),
                    "conversation_id": conv_id,
                    "execution_id": exec_id,
                    "openwa_sent": openwa_sent,
                }

    if business.get("auto_reply_enabled", True) is False:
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
                    outbound_body="",
                    workflow_id=None,
                    workflow_name="",
                    blocked=False,
                    trace=[],
                    execution_status="paused_autoreply",
                    outbound_messages=[],
                    from_name=from_name,
                    reason="autoreply_disabled",
                    flagged=False,
                    test_mode=bool(message_data.get("test_mode")),
                )
        logger.info(
            "Inbound auto-reply disabled for tenant %s; recorded message %s without replying.",
            tenant_id,
            message_id,
        )
        return {
            "status": "inbound_only",
            "blocked": False,
            "reason": "autoreply_disabled",
            "reply": "",
            "replies": [],
            "trace": [],
            "workflow_id": None,
            "workflow_name": None,
            "conversation_id": conversation_id,
            "execution_id": execution_id,
            "openwa_sent": False,
        }

    import re as _re

    def _is_greeting(text: str) -> bool:
        cleaned = _re.sub(r"[^a-z\s]", "", (text or "").lower()).strip()
        return cleaned in {
            "hi", "hii", "hiii", "hello", "helo", "hey", "heyy", "hola",
            "namaste", "good morning", "good afternoon", "good evening",
            "start", "menu", "main menu", "restart",
        }

    is_greeting_turn = bool(active_workflows and _is_greeting(body))
    if is_greeting_turn:
        pending_node_id = None
        pending_workflow_id = None
        prev_pending_query = None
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
    cta_buttons: list[Dict[str, str]] = []
    next_pending_query: str | None = None
    next_session_state: Dict[str, Any] | None = None
    execution_status = "completed"

    if is_greeting_turn:
        biz_name = (tenant.name if tenant else None) or str(business.get("shop_name") or "IntraFlow")
        if business.get("use_case") == "mobile_parts_and_repair_machines":
            base_greeting = f"Hi! 👋 Welcome to {biz_name} (Mobile Displays, Parts & Repair Machines). How can I help you today?"
            menu_options = ["Mobile Displays & Parts", "Repair Machines", "Shop Address & Call", "Build / View Cart"]
        else:
            base_greeting = f"Hi! 👋 Welcome to {biz_name}. How can I help you today?"
            menu_options = list(business.get("greeting_options") or ["Track Order", "Product & Stock", "Customer Support", "Share Feedback"])[:10]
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
        effective_msg = f"{prev_pending_query} {body}".strip() if (pending_node_id and prev_pending_query) else body
        outcome = await run_workflow_async(
            workflow["definition"],
            effective_msg,
            business=business,
            start_node_id=pending_node_id,
            session_state=prev_session_state,
        )
        replies_list = [r for r in (outcome.get("replies") or []) if r]
        reply = outcome.get("reply") or ("Thanks, I have that." if not replies_list else "\n".join(replies_list))
        if not replies_list and reply:
            replies_list = [reply]
        trace = outcome.get("trace") or []
        next_node_id = outcome.get("next_node_id")
        menu_options = outcome.get("menu_options") or []
        template_dispatch = outcome.get("template_dispatch")
        cta_buttons = outcome.get("cta_buttons") or []
        next_pending_query = outcome.get("pending_query")
        next_session_state = outcome.get("session_state")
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
                "recent_messages": (prev_session_state or {}).get("recent_messages") or [],
            },
        )
        reply = result.get("response") or ""
        if reply:
            replies_list = [reply]
        buttons = result.get("buttons")
        res_meta = result.get("metadata") or {}
        if res_meta.get("cta_buttons"):
            cta_buttons = res_meta["cta_buttons"]
        if res_meta.get("template_dispatch"):
            template_dispatch = res_meta["template_dispatch"]
        guard_mode = str(business.get("parent_guard_mode") or "fast_hybrid").lower()
        if res_meta.get("blocked") and guard_mode != "monitor_only":
            blocked = True
            execution_status = "blocked"
            reason = str(res_meta.get("reason") or "off_scope")
        elif res_meta.get("blocked") and not reason.startswith("monitored:"):
            reason = f"monitored:{res_meta.get('reason') or 'off_scope'}"
        message_queue_counter.labels(status="blocked" if blocked else "processed").inc()

    openwa_sent = False
    if replies_list and not skip_openwa:
        try:
            if message_data.get("provider") == "meta":
                from src.services.meta_whatsapp_client import MetaWhatsAppClient

                meta_client = MetaWhatsAppClient.from_business(business)
                for idx, chunk in enumerate(replies_list):
                    chunk = _re.sub(r"\*\*(.+?)\*\*", r"*\1*", chunk)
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
                            logger.info("Meta template send fallback to interactive/text: %s", tpl_exc)
                    if cta_buttons and idx == len(replies_list) - 1:
                        map_btn = next((b for b in cta_buttons if b.get("type") == "url"), None)
                        phone_btn = next((b for b in cta_buttons if b.get("type") == "phone"), None)
                        if map_btn:
                            body_with_call = chunk
                            if phone_btn and phone_btn.get("url"):
                                body_with_call = f"{chunk}\n📞 Call Me: {phone_btn['url'].replace('tel:', '')}"
                            await meta_client.send_cta_url_message(
                                to=from_number,
                                body_text=body_with_call,
                                cta_label="Locate Me",
                                cta_url=map_btn["url"],
                                phone_number_id=message_data.get("phone_number_id") or None,
                            )
                            continue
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
                import random
                openwa = OpenWAClient()
                await openwa.send_typing_state(session_id=session_id, to=from_number, state="typing")
                await asyncio.sleep(random.uniform(1.2, 2.5))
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
                            await asyncio.sleep(random.uniform(1.0, 2.0))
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
                cta_buttons=cta_buttons,
                menu_options=menu_options,
                pending_query=next_pending_query,
                session_state=next_session_state,
                reason=reason,
                flagged=bool(
                    blocked
                    or reason.startswith("monitored:")
                    or (active_workflows and not workflow and not is_greeting_turn)
                ),
                test_mode=bool(message_data.get("test_mode")),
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


OPENWA_OUTBOUND_QUEUE = "openwa_outbound_messages"
OPENWA_HOURLY_CAP = 40
OPENWA_DAILY_CAP = 180


async def check_openwa_rate_budget(session_id: str) -> bool:
    """Enforce per-session hourly/daily anti-ban caps in Redis."""
    from datetime import datetime

    try:
        redis = await get_redis()
        now = datetime.utcnow()
        hour_key = f"openwa_rate:{session_id}:h:{now.strftime('%Y%m%d%H')}"
        day_key = f"openwa_rate:{session_id}:d:{now.strftime('%Y%m%d')}"
        cur_h = int(await redis.get(hour_key) or 0)
        cur_d = int(await redis.get(day_key) or 0)
        if cur_h >= OPENWA_HOURLY_CAP or cur_d >= OPENWA_DAILY_CAP:
            logger.warning(
                "OpenWA anti-ban rate cap reached for %s (hour=%s/%s, day=%s/%s); skipping send",
                session_id, cur_h, OPENWA_HOURLY_CAP, cur_d, OPENWA_DAILY_CAP,
            )
            return False
        h_count = await redis.incr(hour_key)
        if h_count == 1:
            await redis.expire(hour_key, 3700)
        d_count = await redis.incr(day_key)
        if d_count == 1:
            await redis.expire(day_key, 86500)
    except Exception:
        pass
    return True


async def queue_openwa_outbound(job: Dict[str, Any]) -> bool:
    """Enqueue a one-way OpenWA outbound message for paced, single-concurrency FIFO delivery."""
    try:
        redis = await get_redis()
        await redis.lpush(OPENWA_OUTBOUND_QUEUE, json.dumps(job))
        message_queue_counter.labels(status="openwa_outbound_queued").inc()
        logger.info(
            "Queued OpenWA outbound job: session=%s target=%s",
            job.get("session_id"),
            job.get("to") or job.get("invite_link"),
        )
        return True
    except Exception as exc:
        logger.error("Failed to queue OpenWA outbound job: %s", exc, exc_info=True)
        return False


def randomize_openwa_text(text: str, event_type: str = "") -> str:
    """Fast local fallback variation so multi-recipient OpenWA messages are never byte-identical."""
    import random

    raw = (text or "").strip()
    if not raw:
        return raw

    if "attendance" in (event_type or "").lower() or "check" in (event_type or "").lower():
        signoffs = [
            "— Attendance Desk",
            "— MT Staff Log",
            "— Store Update",
            "— Daily Tracker",
            "— Team Desk",
        ]
    else:
        signoffs = [
            "— Manish Traders",
            "— MT Desk",
            "— Store Update",
            "— Team Notice",
        ]

    prefixes = ["", "", "• ", "📌 "]
    prefix = random.choice(prefixes)
    signoff = random.choice(signoffs)
    body = f"{prefix}{raw}" if prefix and not raw.startswith(prefix) else raw
    return f"{body}\n_{signoff}_"


async def rephrase_openwa_text(text: str, event_type: str = "") -> str:
    """Use OpenRouter free model with minimal tokens to subtly reword one-way OpenWA messages."""
    import httpx

    raw = (text or "").strip()
    if not raw or event_type == "direct_chat":
        return raw

    api_key = (settings.OPENROUTER_API_KEY or "").strip()
    if not api_key:
        return randomize_openwa_text(raw, event_type)

    base_url = (settings.OPENROUTER_BASE_URL or "https://openrouter.ai/api/v1").rstrip("/")
    model = settings.LLM_MODEL if "openrouter" in (settings.LLM_MODEL or "").lower() else "openrouter/free"

    try:
        async with httpx.AsyncClient(timeout=12.0) as client:
            resp = await client.post(
                f"{base_url}/chat/completions",
                headers={
                    "Authorization": f"Bearer {api_key}",
                    "Content-Type": "application/json",
                },
                json={
                    "model": model,
                    "max_tokens": 180,
                    "temperature": 0.85,
                    "reasoning": {"effort": "none"},
                    "messages": [
                        {
                            "role": "system",
                            "content": "Rewrite this WhatsApp alert in fresh, natural human wording (vary sentence structure/phrases) while keeping all names, IDs, dates, times, and numbers exact. Keep it very short (1-3 lines). Output only the message.",
                        },
                        {"role": "user", "content": raw[:400]},
                    ],
                },
            )
            if resp.status_code < 400:
                data = resp.json() or {}
                choices = data.get("choices") or []
                rephrased = str(((choices[0] or {}).get("message") or {}).get("content") or "").strip() if choices else ""
                if 10 <= len(rephrased) <= 500:
                    logger.info("OpenRouter rephrased OpenWA %s via %s", event_type or "alert", data.get("model") or model)
                    return rephrased
    except Exception as exc:
        logger.warning("OpenRouter rephrase fallback to local randomizer: %s", exc)

    return randomize_openwa_text(raw, event_type)


async def _update_outbound_message_status(
    message_db_id: str,
    status: str,
    note: str = "",
    error: str = "",
) -> None:
    """Persist real OpenWA delivery outcome back to the Message row."""
    if not message_db_id:
        return
    try:
        from datetime import datetime
        from uuid import UUID
        from sqlalchemy.orm.attributes import flag_modified
        from src.database.connection import async_session_maker
        from src.database.models import Message

        msg_uuid = UUID(str(message_db_id))
        async with async_session_maker() as db:
            msg = await db.get(Message, msg_uuid)
            if msg is None:
                return
            meta = dict(msg.extra_metadata or {})
            meta["status"] = status
            if status == "sent":
                meta["sent_at"] = f"{datetime.utcnow().isoformat()}Z"
                meta.pop("error", None)
                meta.pop("delivery_error", None)
                meta.pop("openwa_note", None)
            else:
                if error:
                    meta["error"] = str(error)[:400]
                    meta["delivery_error"] = str(error)[:400]
                if note:
                    meta["openwa_note"] = str(note)[:400]
            msg.extra_metadata = meta
            flag_modified(msg, "extra_metadata")
            await db.commit()
    except Exception as exc:
        logger.warning("Failed to update outbound message status for %s: %s", message_db_id, exc)


async def process_openwa_outbound_job(job: Dict[str, Any]) -> bool:
    """Deliver a single queued one-way OpenWA message with human-like typing, text randomizer & anti-ban guards."""
    import random
    from src.services.openwa_client import OpenWAClient

    session_id = str(job.get("session_id") or "").strip()
    to = str(job.get("to") or "").strip()
    invite_link = str(job.get("invite_link") or "").strip()
    image_base64 = str(job.get("image_base64") or job.get("file_base64") or "")
    image_filename = str(job.get("image_filename") or job.get("filename") or "image.png")
    mimetype = str(job.get("mimetype") or "").strip()
    message_db_id = str(job.get("message_db_id") or "").strip()

    if not session_id or (not to and not invite_link):
        await _update_outbound_message_status(message_db_id, "failed", error="Missing OpenWA session or recipient")
        return False

    if not bool(job.get("bypass_rate_cap")) and not await check_openwa_rate_budget(session_id):
        message_queue_counter.labels(status="openwa_outbound_rate_capped").inc()
        await _update_outbound_message_status(message_db_id, "failed", error="OpenWA rate cap reached; message not sent")
        return False

    raw_text = str(job.get("text") or "").strip()
    text = raw_text if image_base64 else await rephrase_openwa_text(raw_text, str(job.get("event_type") or ""))

    openwa = OpenWAClient()
    if not to:
        try:
            to = str(await openwa.join_group_by_link(session_id, invite_link)).strip()
        except Exception as exc:
            logger.warning("OpenWA group join failed for %s: %s", invite_link, exc)
            await _update_outbound_message_status(message_db_id, "failed", error=f"Group join failed: {exc}")
            return False
        if not to:
            logger.info("OpenWA outbound skipped: group invite did not resolve to a group JID")
            await _update_outbound_message_status(message_db_id, "failed", error="Group invite did not resolve to a group JID")
            return False
    if to.endswith("@g.us"):
        joined_groups = await openwa.get_joined_groups(session_id)
        if joined_groups is not None:
            joined_ids = {str(g.get("id") or "").strip() for g in joined_groups if isinstance(g, dict)}
            if to not in joined_ids:
                logger.info("OpenWA outbound skipped: session %s is not a member of group %s", session_id, to)
                await _update_outbound_message_status(
                    message_db_id,
                    "failed",
                    error="WhatsApp number is not a member of this group",
                )
                return False
        group_info = await openwa.get_group_info(session_id, to)
        if group_info and group_info.get("isReadOnly") is True:
            logger.warning("OpenWA outbound skipped: group %s is admin-only (isReadOnly=True) for session %s", to, session_id)
            await _update_outbound_message_status(
                message_db_id,
                "failed",
                error="Admin-only group and our WhatsApp number is not an admin",
            )
            return False

    # Random human reaction/think delay before starting to type
    await asyncio.sleep(random.uniform(0.8, 4.2))
    await openwa.send_typing_state(session_id=session_id, to=to, state="typing")
    typing_delay = min(3.2, max(1.1, len(text) / 85.0)) + random.uniform(0.3, 1.4)
    await asyncio.sleep(typing_delay)

    try:
        if image_base64:
            import mimetypes

            resolved_mime = mimetype or mimetypes.guess_type(image_filename)[0] or (
                "application/pdf" if image_filename.lower().endswith(".pdf") else "image/png"
            )
            if resolved_mime.startswith("image/"):
                await openwa.send_image_message(
                    session_id=session_id,
                    to=to,
                    image_base64=image_base64,
                    filename=image_filename,
                    caption=text,
                    mimetype=resolved_mime,
                )
            else:
                await openwa.send_document_message(
                    session_id=session_id,
                    to=to,
                    document_base64=image_base64,
                    filename=image_filename,
                    caption=text,
                    mimetype=resolved_mime,
                )
        else:
            await openwa.send_text_message(session_id=session_id, to=to, text=text)
    except Exception as exc:
        await _update_outbound_message_status(message_db_id, "failed", error=str(exc))
        raise

    await _update_outbound_message_status(message_db_id, "sent")
    message_queue_counter.labels(status="openwa_outbound_sent").inc()
    return True


async def start_openwa_outbound_worker():
    """Single-concurrency FIFO worker for one-way OpenWA messages with randomized human timing."""
    import random

    logger.info("Starting OpenWA outbound delivery queue worker")
    redis = await get_redis()

    while True:
        try:
            result = await redis.brpop(OPENWA_OUTBOUND_QUEUE, timeout=1)
            if result:
                _, job_json = result
                job = json.loads(job_json)
                try:
                    await process_openwa_outbound_job(job)
                except Exception as exc:
                    logger.warning("OpenWA outbound delivery failed for %s: %s", job.get("to"), exc)
                if random.random() < 0.12:
                    await asyncio.sleep(random.uniform(12.0, 22.0))
                else:
                    await asyncio.sleep(random.uniform(3.0, 9.5))
            else:
                await asyncio.sleep(0.2)
        except Exception as exc:
            logger.error("OpenWA outbound worker error: %s", exc, exc_info=True)
            await asyncio.sleep(1)


async def send_expiring_conversation_reminders(
    min_age_hours: float = 20.0,
    max_age_hours: float = 23.5,
    dry_run: bool = False,
    tenant_id: str | None = None,
) -> Dict[str, Any]:
    """Send a polite end-of-day / pre-expiry check-in to active WhatsApp conversations nearing 24h expiry."""
    import uuid
    from uuid import UUID
    from datetime import datetime, timedelta
    from sqlalchemy import select, and_, func
    from src.database.connection import async_session_maker
    from src.database.models import Conversation, ConversationStatus, Message, Tenant, User

    now = datetime.utcnow()
    window_start = now - timedelta(hours=max_age_hours)
    window_end = now - timedelta(hours=min_age_hours)
    sent_items: list[Dict[str, Any]] = []

    async with async_session_maker() as session:
        last_in_sq = (
            select(
                Message.conversation_id.label("conv_id"),
                func.max(Message.created_at).label("last_inbound_at"),
            )
            .where(Message.direction == "inbound")
            .group_by(Message.conversation_id)
            .subquery()
        )
        stmt = (
            select(Conversation, User, Tenant, last_in_sq.c.last_inbound_at)
            .join(User, User.id == Conversation.user_id)
            .join(Tenant, Tenant.id == Conversation.tenant_id)
            .join(last_in_sq, last_in_sq.c.conv_id == Conversation.id)
            .where(
                and_(
                    Conversation.status == ConversationStatus.ACTIVE,
                    last_in_sq.c.last_inbound_at >= window_start,
                    last_in_sq.c.last_inbound_at <= window_end,
                )
            )
        )
        if tenant_id:
            stmt = stmt.where(Conversation.tenant_id == UUID(str(tenant_id)))

        rows = (await session.execute(stmt)).all()
        for conv, contact, tenant, last_inbound_at in rows:
            meta = dict(conv.extra_metadata or {})
            prev_rem = meta.get("expiry_reminder_sent_at")
            if prev_rem:
                try:
                    if datetime.fromisoformat(str(prev_rem)) >= last_inbound_at:
                        continue
                except Exception:
                    pass

            phone = str(contact.phone_number or contact.whatsapp_id or "").split("#")[0].split("@")[0].strip()
            if not phone or phone == "unknown":
                continue

            biz = dict(tenant.context or {})
            if biz.get("auto_reply_enabled", True) is False or biz.get("auto_expiry_reminders_enabled", True) is False:
                continue
            shop_name = str(biz.get("shop_name") or tenant.name or "our team")
            cart_items = list(meta.get("cart_items") or [])
            if cart_items:
                total_pcs = sum(int(c.get("quantity") or 0) for c in cart_items)
                text = (
                    f"Hi! Your cart still has {total_pcs} item(s) waiting. "
                    f"Do you need anything more, or would you like to confirm your order before today's session closes? "
                    f"Thank you for contacting {shop_name}!"
                )
                opts = ["Confirm Order", "View Cart", "Main Menu"]
            else:
                text = (
                    f"Hi! Just checking in before today's session closes — do you need anything more? "
                    f"Feel free to reply anytime. Thank you for contacting {shop_name}!"
                )
                opts = ["Mobile Displays & Parts", "Repair Machines", "Shop Address & Call"]

            sent_ok = False
            if not dry_run:
                pnid = str(biz.get("meta_phone_number_id") or "").strip() or None
                try:
                    from src.services.meta_whatsapp_client import MetaWhatsAppClient

                    await MetaWhatsAppClient.from_business(biz).send_interactive_menu(
                        to=phone,
                        body_text=text,
                        options=opts,
                        phone_number_id=pnid,
                    )
                    sent_ok = True
                except Exception as exc:
                    logger.warning("Expiry reminder Meta send failed for %s: %s", phone, exc)

                from src.config.settings import settings as app_settings
                session.add(
                    Message(
                        tenant_id=tenant.id,
                        conversation_id=conv.id,
                        message_id=f"exp-{uuid.uuid4()}",
                        direction="outbound",
                        content=text if app_settings.STORE_WHATSAPP_CHATS else "[Expiry reminder receipt]",
                        extra_metadata={"buttons": [{"label": o, "type": "reply"} for o in opts], "expiry_reminder": True},
                    )
                )
                meta["expiry_reminder_sent_at"] = now.isoformat()
                conv.extra_metadata = meta

            sent_items.append({
                "conversation_id": str(conv.id),
                "phone": phone,
                "tenant_slug": tenant.slug,
                "last_inbound_at": last_inbound_at.isoformat(),
                "sent": sent_ok if not dry_run else False,
                "dry_run": dry_run,
                "message": text,
            })

        if not dry_run and sent_items:
            await session.commit()

    return {"checked": len(sent_items), "reminders": sent_items}


async def start_expiry_reminder_worker(interval_seconds: int = 1800):
    """Periodically check for active conversations nearing WhatsApp's 24h expiry window."""
    logger.info("Starting expiring-conversation reminder worker (interval=%ss)", interval_seconds)
    while True:
        try:
            await asyncio.sleep(interval_seconds)
            res = await send_expiring_conversation_reminders()
            if res.get("checked"):
                logger.info("Sent %d expiring-conversation reminder(s)", res["checked"])
        except asyncio.CancelledError:
            break
        except Exception as exc:
            logger.warning("Expiry reminder worker error: %s", exc)
            await asyncio.sleep(60)


async def run_morning_stock_updates_once() -> Dict[str, Any]:
    """Trigger daily 10:00 AM IST stock updates on workspaces connected to inventory-manager-mcp."""
    from sqlalchemy import select
    from src.database.connection import async_session_maker
    from src.database.models import Tenant
    from src.services.client_mcp_service import ClientMCPClient, mint_client_mcp_jwt

    dispatched: list[Dict[str, Any]] = []
    async with async_session_maker() as session:
        tenants = (await session.execute(select(Tenant))).scalars().all()
        for tenant in tenants:
            t_ctx = dict(tenant.context or {})
            if t_ctx.get("auto_morning_stock_enabled", True) is False:
                continue
            allowed_ev = [str(e).strip().lower() for e in (t_ctx.get("allowed_auto_events") or []) if str(e).strip()]
            if allowed_ev and "stock_update" not in allowed_ev:
                continue
            mcp_cfg = dict(t_ctx.get("client_mcp") or {})
            if not mcp_cfg.get("url") or not mcp_cfg.get("secret"):
                continue
            try:
                tok = mint_client_mcp_jwt(
                    secret=mcp_cfg["secret"],
                    tenant_id=str(mcp_cfg.get("tenant_id") or "inventory-manager"),
                    issuer=str(mcp_cfg.get("issuer") or "intraflow"),
                    audience=str(mcp_cfg.get("audience") or "inventory-manager-mcp"),
                    subject="morning-stock-scheduler",
                    is_customer=True,
                    customer_id="scheduler",
                    customer_name="IntraFlow 10AM Scheduler",
                    store_id=mcp_cfg.get("store_id") or 1,
                    permissions=["products", "admin_waba"],
                )
                res = await ClientMCPClient(mcp_cfg["url"], tok, timeout=20.0).call_tool(
                    "dispatch_morning_stock_updates",
                    {"only_due_morning": True, "dry_run": False},
                )
                dispatched.append({"tenant": tenant.slug, "result": res})
            except Exception as exc:
                logger.debug("Morning stock check skipped/failed for %s: %s", tenant.slug, exc)
    return {"checked": len(dispatched), "dispatched": dispatched}


async def start_morning_stock_worker(poll_seconds: int = 60):
    """Background scheduler firing daily at 10:00 AM IST (Asia/Kolkata)."""
    from datetime import datetime
    from zoneinfo import ZoneInfo

    ist = ZoneInfo("Asia/Kolkata")
    last_fired_date = ""
    logger.info("Starting 10:00 AM IST morning stock update worker")
    while True:
        try:
            await asyncio.sleep(poll_seconds)
            now_ist = datetime.now(ist)
            today_str = now_ist.date().isoformat()
            if now_ist.hour == 10 and now_ist.minute < 15 and last_fired_date != today_str:
                await run_morning_stock_updates_once()
                last_fired_date = today_str
        except asyncio.CancelledError:
            break
        except Exception as exc:
            logger.warning("Morning stock worker error: %s", exc)
            await asyncio.sleep(60)
