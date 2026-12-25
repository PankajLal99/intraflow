import base64
import hashlib
import hmac
from io import BytesIO
import re
import secrets
import time
from typing import Any, Dict, Optional
from urllib.parse import quote

import httpx
import qrcode
from fastapi import HTTPException, status

from src.config.settings import settings
from src.services.openwa_client import OpenWAClient
from src.services.queue_service import get_redis


def normalize_phone(value: str) -> str:
    digits = re.sub(r"\D", "", value or "")
    if len(digits) == 10 and digits.startswith(("6", "7", "8", "9")):
        digits = f"91{digits}"
    if len(digits) < 10 or len(digits) > 15:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Enter a valid phone number with country code.")
    return digits


def _otp_hash(code: str) -> str:
    return hashlib.sha256(f"{settings.JWT_SECRET}:{code}".encode()).hexdigest()


async def send_phone_otp(principal_id: str, phone: str) -> None:
    if not settings.OPENWA_OTP_SESSION_ID:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="WhatsApp OTP is not configured. Set OPENWA_OTP_SESSION_ID to a connected platform session.",
        )
    normalized = normalize_phone(phone)
    code = f"{secrets.randbelow(900000) + 100000:06d}"
    redis = await get_redis()
    key = f"phone_otp:{principal_id}"
    await redis.set(f"{key}:hash", _otp_hash(code), ex=300)
    await redis.set(f"{key}:phone", normalized, ex=300)
    await redis.set(f"{key}:attempts", "0", ex=300)
    await OpenWAClient().send_text_message(
        settings.OPENWA_OTP_SESSION_ID,
        normalized,
        f"Your IntraFlow verification code is {code}. It expires in 5 minutes. Do not share it.",
    )


async def verify_phone_otp(principal_id: str, phone: str, code: str) -> str:
    redis = await get_redis()
    key = f"phone_otp:{principal_id}"
    expected = await redis.get(f"{key}:hash")
    expected_phone = await redis.get(f"{key}:phone")
    if not expected or not expected_phone:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="OTP expired or was never requested.")
    attempts = int(await redis.get(f"{key}:attempts") or 0)
    if attempts >= 5:
        await redis.delete(f"{key}:hash", f"{key}:phone", f"{key}:attempts")
        raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail="Too many OTP attempts. Request a new code.")
    normalized = normalize_phone(phone)
    if normalized != str(expected_phone) or not hmac.compare_digest(expected, _otp_hash(code.strip())):
        await redis.incr(f"{key}:attempts")
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid verification code.")
    await redis.delete(f"{key}:hash", f"{key}:phone", f"{key}:attempts")
    return normalized


def _qr_png_data_url(text: str) -> str:
    img = qrcode.make(text)
    buf = BytesIO()
    img.save(buf, format="PNG")
    return "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode("ascii")


def _extract_digits_phone(raw: Any) -> str:
    digits = re.sub(r"\D", "", str(raw or ""))
    return digits if 10 <= len(digits) <= 15 else ""


async def get_otp_sender_phone(db_phone_fallback: Optional[str] = None) -> str:
    """Resolve the connected WhatsApp number for OPENWA_OTP_SESSION_ID."""
    if settings.OPENWA_OTP_SESSION_ID:
        try:
            info = await OpenWAClient().get_session_status(settings.OPENWA_OTP_SESSION_ID)
            for candidate in (
                info.get("phoneNumber"),
                info.get("phone"),
                info.get("number"),
                (info.get("me") or {}).get("user") if isinstance(info.get("me"), dict) else None,
                (info.get("me") or {}).get("id") if isinstance(info.get("me"), dict) else None,
                (info.get("wid") or {}).get("user") if isinstance(info.get("wid"), dict) else None,
            ):
                digits = _extract_digits_phone(candidate)
                if digits:
                    return digits
        except Exception:
            pass
    fallback = _extract_digits_phone(db_phone_fallback)
    if fallback:
        return fallback
    raise HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail="Platform WhatsApp sender is not connected yet. Ask the admin to pair the OTP session.",
    )


async def create_inbound_hi_challenge(principal_id: str, phone: str, db_phone_fallback: Optional[str] = None) -> Dict[str, Any]:
    """Generate a QR + wa.me link so the user messages IntraFlow first (anti-spam)."""
    if not settings.OPENWA_OTP_SESSION_ID:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="WhatsApp verification is not configured.",
        )
    normalized = normalize_phone(phone)
    sender_phone = await get_otp_sender_phone(db_phone_fallback=db_phone_fallback)
    code = f"{secrets.randbelow(900000) + 100000:06d}"
    redis = await get_redis()
    key = f"phone_hi:{principal_id}"
    await redis.set(f"{key}:phone", normalized, ex=600)
    await redis.set(f"{key}:code", code, ex=600)
    await redis.set(f"{key}:ts", str(int(time.time())), ex=600)

    msg = f"Hi, verify my IntraFlow account: {code}"
    wa_me_url = f"https://wa.me/{sender_phone}?text={quote(msg)}"
    return {
        "sender_phone": sender_phone,
        "phone_number": normalized,
        "verify_code": code,
        "wa_me_url": wa_me_url,
        "qr_data_url": _qr_png_data_url(wa_me_url),
        "expires_in": 600,
    }


async def check_inbound_hi_and_verify(principal_id: str, phone: str) -> Dict[str, Any]:
    """Check if the user's phone number sent a Hi / verification message to OPENWA_OTP_SESSION_ID."""
    if not settings.OPENWA_OTP_SESSION_ID:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="WhatsApp verification is not configured.",
        )
    redis = await get_redis()
    key = f"phone_hi:{principal_id}"
    expected_phone = await redis.get(f"{key}:phone")
    expected_code = await redis.get(f"{key}:code")
    started_ts = int(await redis.get(f"{key}:ts") or 0)
    if not expected_phone or not expected_code:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Verification QR expired. Generate a new QR.")

    normalized = normalize_phone(phone)
    if normalized != str(expected_phone):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Phone number changed. Generate a new QR.")

    client = OpenWAClient()
    chat_id = f"{normalized}@c.us"
    matched_code = False
    matched_hi = False

    try:
        async with httpx.AsyncClient(timeout=12.0) as http:
            ref = await client._resolve_session_ref(http, settings.OPENWA_OTP_SESSION_ID)
            resp = await http.get(
                f"{client.base_url}/sessions/{ref}/chats/{chat_id}/messages",
                params={"limit": 10},
                headers=client.headers,
            )
            messages = []
            if resp.status_code < 400:
                raw = resp.json()
                messages = raw.get("data") if isinstance(raw, dict) else (raw if isinstance(raw, list) else [])

            for m in messages:
                if not isinstance(m, dict) or m.get("fromMe"):
                    continue
                msg_ts = int(m.get("timestamp") or m.get("t") or 0)
                if msg_ts > 10_000_000_000:
                    msg_ts //= 1000
                if started_ts and msg_ts and msg_ts < (started_ts - 90):
                    continue
                body = str(m.get("body") or m.get("text") or m.get("caption") or "").strip()
                low = body.lower()
                if str(expected_code) in body:
                    matched_code = True
                    break
                if re.search(r"\b(hi|hello|hey|verify|start)\b", low):
                    matched_hi = True
    except Exception:
        pass

    if matched_code:
        await redis.delete(f"{key}:phone", f"{key}:code", f"{key}:ts")
        return {"verified": True, "mode": "inbound_code", "phone_number": normalized, "otp_sent": False, "waiting": False}

    if matched_hi:
        await redis.delete(f"{key}:phone", f"{key}:code", f"{key}:ts")
        await send_phone_otp(principal_id, normalized)
        return {
            "verified": False,
            "mode": "inbound_hi_otp",
            "phone_number": normalized,
            "otp_sent": True,
            "waiting": False,
            "masked_phone": f"••••{normalized[-4:]}",
        }

    return {
        "verified": False,
        "otp_sent": False,
        "waiting": True,
        "phone_number": normalized,
        "detail": f"Waiting for your Hi message from +{normalized}.",
    }
