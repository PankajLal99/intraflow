from fastapi import HTTPException, Request, status

from src.config.settings import settings
from src.services.queue_service import get_redis


async def enforce_auth_rate_limit(request: Request, subject: str, action: str, limit: int, window: int = 300) -> None:
    if settings.ENVIRONMENT == "test":
        return
    client_ip = request.client.host if request.client else "unknown"
    normalized = (subject or "").strip().lower()[:160]
    redis = await get_redis()
    keys = (
        f"auth_rate:{action}:ip:{client_ip}",
        f"auth_rate:{action}:subject:{normalized}",
    )
    for key in keys:
        count = int(await redis.incr(key) or 0)
        if count == 1:
            await redis.expire(key, window)
        if count > limit:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Too many attempts. Please wait a few minutes and try again.",
            )
