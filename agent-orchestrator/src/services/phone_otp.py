import hashlib
import hmac
import re
import secrets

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
