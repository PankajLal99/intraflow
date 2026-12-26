"""List WhatsApp conversations for the signed-in workspace."""

import logging
import uuid
from pathlib import Path
from typing import Dict, List
from uuid import UUID

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from fastapi.responses import FileResponse
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.agents.parent_agent import review_outbound
from src.auth.jwt import get_current_user
from src.billing.usage_limits import require_monthly_message_capacity
from src.database.connection import get_db
from src.database.models import Conversation, ConversationStatus, Message, Tenant, User

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/conversations", tags=["conversations"])
UPLOADS = Path(__file__).resolve().parents[1] / "uploads"
LEGACY_UPLOADS = Path(__file__).resolve().parents[2] / "data" / "uploads"


async def record_exchange(
    session: AsyncSession,
    tenant_id: UUID,
    workflow_name: str,
    customer_message: str,
    reply: str,
    blocked: bool,
) -> None:
    """Store a workflow test as a conversation the inbox can show."""
    whatsapp_id = f"sim-{tenant_id}"
    result = await session.execute(select(User).where(User.whatsapp_id == whatsapp_id))
    contact = result.scalar_one_or_none()
    if contact is None:
        contact = User(
            tenant_id=tenant_id,
            whatsapp_id=whatsapp_id,
            phone_number="Test inbox",
            name="Workflow test",
        )
        session.add(contact)
        await session.flush()

    conversation = Conversation(
        tenant_id=tenant_id,
        user_id=contact.id,
        session_id="workflow-test",
        status=ConversationStatus.COMPLETED if not blocked else ConversationStatus.ACTIVE,
        message_count=2 if reply else 1,
        extra_metadata={"workflow": workflow_name, "blocked": blocked, "source": "test"},
    )
    session.add(conversation)
    await session.flush()

    session.add(Message(
        tenant_id=tenant_id,
        conversation_id=conversation.id,
        message_id=f"in-{uuid.uuid4()}",
        direction="inbound",
        content=customer_message,
    ))
    if reply:
        session.add(Message(
            tenant_id=tenant_id,
            conversation_id=conversation.id,
            message_id=f"out-{uuid.uuid4()}",
            direction="outbound",
            content=reply,
        ))
    await session.commit()


@router.get("/")
async def list_conversations(
    current_user: Dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    from datetime import datetime

    tenant_id = UUID(current_user["tenant_id"])
    result = await db.execute(
        select(Conversation)
        .where(Conversation.tenant_id == tenant_id)
        .order_by(Conversation.started_at.desc())
    )
    conversations = list(result.scalars().all())
    rows = []
    for conversation in conversations:
        preview = await db.execute(
            select(Message)
            .where(Message.conversation_id == conversation.id)
            .order_by(Message.created_at.asc())
        )
        messages = list(preview.scalars().all())
        contact = await db.get(User, conversation.user_id)
        last_msg = messages[-1] if messages else None
        last_meta = (last_msg.extra_metadata or {}) if last_msg else {}
        if last_msg:
            if last_msg.content:
                last = last_msg.content
            elif isinstance(last_meta.get("attachment"), dict) and last_meta["attachment"].get("filename"):
                last = f"Attachment: {last_meta['attachment']['filename']}"
            elif last_meta.get("has_image"):
                last = "Invoice / image"
            else:
                last = ""
        else:
            last = ""
        last_sent_at_raw = last_meta.get("sent_at")
        last_sent_dt = None
        if isinstance(last_sent_at_raw, str) and last_sent_at_raw:
            try:
                last_sent_dt = datetime.fromisoformat(last_sent_at_raw.replace("Z", ""))
            except ValueError:
                last_sent_dt = None
        last_dt = last_sent_dt or (last_msg.created_at if last_msg and last_msg.created_at else conversation.started_at)
        search_text = " ".join(message.content for message in messages if message.content)[:4000]

        meta = conversation.extra_metadata or {}
        read_at_raw = meta.get("read_at")
        read_dt = None
        if isinstance(read_at_raw, str) and read_at_raw:
            try:
                read_dt = datetime.fromisoformat(read_at_raw.replace("Z", ""))
            except ValueError:
                read_dt = None
        last_outbound_dt = max(
            (m.created_at for m in messages if m.direction == "outbound" and m.created_at),
            default=None,
        )
        cutoff_dt = max([d for d in (read_dt, last_outbound_dt) if d is not None], default=None)
        unread_count = sum(
            1
            for m in messages
            if m.direction == "inbound" and (cutoff_dt is None or (m.created_at and m.created_at > cutoff_dt))
        )

        phone = contact.phone_number if contact else ""
        display_name = (
            contact.name
            if contact and contact.name and contact.name != "WhatsApp contact"
            else (phone or "WhatsApp contact")
        )
        rows.append({
            "id": str(conversation.id),
            "contact": display_name,
            "phone": phone,
            "whatsapp_id": contact.whatsapp_id if contact else "",
            "search_text": search_text,
            "status": conversation.status.value if hasattr(conversation.status, "value") else str(conversation.status),
            "workflow": meta.get("workflow") or "",
            "blocked": bool(meta.get("blocked")),
            "tags": meta.get("tags") or [],
            "preview": last[:140],
            "last_message_direction": last_msg.direction if last_msg else "",
            "last_message_status": str(last_meta.get("status") or ""),
            "last_message_error": str(
                last_meta.get("delivery_error")
                or last_meta.get("error")
                or last_meta.get("openwa_note")
                or ""
            ),
            "message_count": conversation.message_count or len(messages),
            "unread_count": unread_count,
            "last_message_at": f"{last_dt.isoformat()}Z" if last_dt else "",
            "started_at": f"{conversation.started_at.isoformat()}Z" if conversation.started_at else "",
        })
    rows.sort(key=lambda r: r["last_message_at"] or r["started_at"], reverse=True)
    return rows


@router.post("/{conversation_id}/read")
async def mark_conversation_read(
    conversation_id: str,
    current_user: Dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    from datetime import datetime

    tenant_id = UUID(current_user["tenant_id"])
    conversation = _owned(await db.get(Conversation, UUID(conversation_id)), tenant_id)
    meta = dict(conversation.extra_metadata or {})
    meta["read_at"] = f"{datetime.utcnow().isoformat()}Z"
    conversation.extra_metadata = meta
    await db.commit()
    return {"id": str(conversation.id), "read_at": meta["read_at"]}


@router.get("/{conversation_id}")
async def get_conversation(
    conversation_id: str,
    current_user: Dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    tenant_id = UUID(current_user["tenant_id"])
    conversation = await db.get(Conversation, UUID(conversation_id))
    if conversation is None or conversation.tenant_id != tenant_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found")
    contact = await db.get(User, conversation.user_id)
    result = await db.execute(
        select(Message)
        .where(Message.conversation_id == conversation.id)
        .order_by(Message.created_at.asc())
    )
    messages = [
        {
            "id": str(message.id),
            "direction": message.direction,
            "content": message.content,
            "created_at": f"{message.created_at.isoformat()}Z" if message.created_at else "",
            "sent_at": str((message.extra_metadata or {}).get("sent_at") or ""),
            "attachment": (message.extra_metadata or {}).get("attachment"),
            "has_image": bool((message.extra_metadata or {}).get("has_image")),
            "image_bytes": (message.extra_metadata or {}).get("image_bytes") or 0,
            "buttons": (message.extra_metadata or {}).get("buttons") or [],
            "status": str((message.extra_metadata or {}).get("status") or ""),
            "delivery_error": str(
                (message.extra_metadata or {}).get("delivery_error")
                or (message.extra_metadata or {}).get("error")
                or (message.extra_metadata or {}).get("openwa_note")
                or ""
            ),
        }
        for message in result.scalars().all()
    ]
    phone = contact.phone_number if contact else ""
    display_name = (
        contact.name
        if contact and contact.name and contact.name != "WhatsApp contact"
        else (phone or "WhatsApp contact")
    )
    return {
        "id": str(conversation.id),
        "contact": display_name,
        "phone": phone,
        "status": conversation.status.value if hasattr(conversation.status, "value") else str(conversation.status),
        "workflow": (conversation.extra_metadata or {}).get("workflow") or "",
        "blocked": bool((conversation.extra_metadata or {}).get("blocked")),
        "tags": (conversation.extra_metadata or {}).get("tags") or [],
        "messages": messages,
    }


class TagUpdate(BaseModel):
    tags: List[str]


def _clean_tags(tags: List[str]) -> List[str]:
    cleaned: List[str] = []
    seen = set()
    for tag in tags:
        text = " ".join(str(tag).split())[:24]
        key = text.lower()
        if text and key not in seen and len(cleaned) < 8:
            cleaned.append(text)
            seen.add(key)
    return cleaned


def _owned(conversation: Conversation | None, tenant_id: UUID) -> Conversation:
    if conversation is None or conversation.tenant_id != tenant_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found")
    return conversation


@router.patch("/{conversation_id}/tags")
async def update_tags(
    conversation_id: str,
    request: TagUpdate,
    current_user: Dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    tenant_id = UUID(current_user["tenant_id"])
    conversation = _owned(await db.get(Conversation, UUID(conversation_id)), tenant_id)
    meta = dict(conversation.extra_metadata or {})
    meta["tags"] = _clean_tags(request.tags)
    conversation.extra_metadata = meta
    await db.commit()
    return {"id": str(conversation.id), "tags": meta["tags"]}


@router.get("/attachments/{file_id}")
async def open_attachment(
    file_id: str,
    current_user: Dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    tenant_id = UUID(current_user["tenant_id"])
    result = await db.execute(select(Message).where(Message.tenant_id == tenant_id))
    match = None
    for message in result.scalars().all():
        attachment = (message.extra_metadata or {}).get("attachment") or {}
        if attachment.get("file_id") == file_id:
            match = attachment
            break
    if match is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Attachment not found")
    path = UPLOADS / str(tenant_id) / file_id
    if not path.is_file():
        legacy_path = LEGACY_UPLOADS / str(tenant_id) / file_id
        if legacy_path.is_file():
            path = legacy_path
        else:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Attachment not found")
    return FileResponse(path, media_type=match.get("content_type") or "application/octet-stream", filename=match.get("filename") or "file")


@router.post("/{conversation_id}/messages")
async def send_message(
    conversation_id: str,
    content: str = Form(""),
    file: UploadFile | None = File(None),
    current_user: Dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    tenant_id = UUID(current_user["tenant_id"])
    conversation = _owned(await db.get(Conversation, UUID(conversation_id)), tenant_id)
    caption = content.strip()
    payload = b""
    filename = ""
    content_type = ""
    if file is not None and file.filename:
        filename = Path(file.filename).name
        content_type = file.content_type or ""
        payload = await file.read()
        if not payload and not caption:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Add a message or a file.")
    elif not caption:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Write a message or choose a file.")

    review = await review_outbound(caption, filename, payload, content_type)
    if not review.allow:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=review.message or "Blocked by the parent agent.")
    if conversation.session_id not in {"workflow-test", "simulator"}:
        await require_monthly_message_capacity(db, tenant_id)

    attachment = None
    if payload:
        from src.config.settings import settings as app_settings
        from src.agents.parent_agent import _image_kind
        detected = _image_kind(payload)
        kind = "image" if detected else "file"
        stored_type = detected or content_type or "application/octet-stream"
        if app_settings.STORE_MEDIA_ON_DISK:
            file_id = str(uuid.uuid4())
            folder = UPLOADS / str(tenant_id)
            folder.mkdir(parents=True, exist_ok=True)
            (folder / file_id).write_bytes(payload)
            attachment = {
                "file_id": file_id,
                "filename": filename,
                "content_type": stored_type,
                "kind": kind,
            }
        else:
            attachment = {
                "filename": filename,
                "content_type": stored_type,
                "kind": kind,
                "size": len(payload),
            }

    is_test_conv = conversation.session_id in {"workflow-test", "simulator"}
    initial_meta = {"status": "test" if is_test_conv else "pending"}
    if attachment:
        initial_meta["attachment"] = attachment
    message = Message(
        tenant_id=tenant_id,
        conversation_id=conversation.id,
        message_id=f"out-{uuid.uuid4()}",
        direction="outbound",
        content=caption or (filename and f"Sent {filename}") or "",
        message_type="image" if attachment and attachment["kind"] == "image" else "document" if attachment else "text",
        extra_metadata=initial_meta,
    )
    conversation.message_count = (conversation.message_count or 0) + 1
    db.add(message)
    await db.commit()
    await db.refresh(message)

    delivered = False
    delivery_error = None
    msg_status = "test" if is_test_conv else "pending"
    contact = await db.get(User, conversation.user_id)
    recipient = (contact.whatsapp_id or contact.phone_number or "").split("#")[0] if contact else ""
    text_to_send = caption or (filename and f"Sent {filename}") or ""
    if recipient and (text_to_send or payload) and not is_test_conv:
        try:
            tenant = await db.get(Tenant, tenant_id)
            from src.services.meta_whatsapp_client import MetaWhatsAppClient
            meta_client = MetaWhatsAppClient.from_business(tenant.context if tenant else None)
            if meta_client.access_token and (
                conversation.session_id == meta_client.phone_number_id
                or (conversation.session_id or "").isdigit()
            ):
                if payload and attachment:
                    media_id = await meta_client.upload_media(
                        payload=payload,
                        filename=filename,
                        content_type=attachment["content_type"],
                        phone_number_id=conversation.session_id,
                    )
                    await meta_client.send_media_message(
                        to=recipient,
                        media_id=media_id,
                        media_type=attachment["kind"],
                        filename=filename,
                        caption=caption,
                        phone_number_id=conversation.session_id,
                    )
                else:
                    await meta_client.send_text_message(
                        to=recipient,
                        text=text_to_send,
                        phone_number_id=conversation.session_id,
                    )
                delivered = True
                msg_status = "sent"
            else:
                from src.services.openwa_client import OpenWAClient
                if payload and attachment:
                    import base64
                    b64_payload = base64.b64encode(payload).decode("ascii")
                    await OpenWAClient().send_image_message(
                        session_id=conversation.session_id,
                        to=recipient,
                        image_base64=b64_payload,
                        filename=filename,
                        caption=caption,
                        mimetype=attachment["content_type"],
                    )
                else:
                    await OpenWAClient().send_text_message(
                        session_id=conversation.session_id,
                        to=recipient,
                        text=text_to_send,
                    )
                delivered = True
                msg_status = "sent"
        except Exception as exc:
            delivery_error = str(exc)
            msg_status = "failed"
            logger.warning("Manual WhatsApp reply delivery failed: %s", exc)

    if not is_test_conv:
        from sqlalchemy.orm.attributes import flag_modified
        meta = dict(message.extra_metadata or {})
        meta["status"] = msg_status
        if delivery_error:
            meta["delivery_error"] = delivery_error[:400]
            meta["error"] = delivery_error[:400]
        else:
            meta.pop("delivery_error", None)
            meta.pop("error", None)
        message.extra_metadata = meta
        flag_modified(message, "extra_metadata")
        await db.commit()

    return {
        "id": str(message.id),
        "direction": message.direction,
        "content": message.content,
        "created_at": f"{message.created_at.isoformat()}Z" if message.created_at else "",
        "attachment": attachment,
        "status": msg_status,
        "delivered": delivered,
        "delivery_error": delivery_error,
        "parent": {"allow": True, "reason": review.reason},
    }


class AgentSuggestRequest(BaseModel):
    prompt: str = ""
    api_url: str = ""


@router.post("/{conversation_id}/agent-suggest")
async def agent_suggest_reply(
    conversation_id: str,
    request: AgentSuggestRequest,
    current_user: Dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Run the AI + External API agent against the latest customer message to draft a reply."""
    from src.workflow.runner import _run_agent_node
    from src.database.models import Tenant

    tenant_id = UUID(current_user["tenant_id"])
    conversation = _owned(await db.get(Conversation, UUID(conversation_id)), tenant_id)
    tenant = await db.get(Tenant, tenant_id)

    query_text = request.prompt.strip()
    if not query_text:
        res = await db.execute(
            select(Message)
            .where(Message.conversation_id == conversation.id)
            .order_by(Message.created_at.desc())
        )
        latest_in = next((m for m in res.scalars().all() if m.direction == "inbound" and m.content), None)
        query_text = latest_in.content if latest_in else "products"

    api_url = request.api_url.strip() or "http://127.0.0.1:8000/api/v1/whatsapp/catalog/products"
    suggestion = await _run_agent_node(
        {"api_url": api_url, "label": "Agent Assist"},
        query_text,
        business=dict(tenant.context or {}) if tenant else {},
    )
    return {"query": query_text, "api_url": api_url, "suggestion": suggestion}
