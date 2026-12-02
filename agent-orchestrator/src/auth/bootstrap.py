"""Create the parent-console admin from the environment, once."""

import logging

from sqlalchemy import select

from src.auth.password import hash_password
from src.config.settings import settings

logger = logging.getLogger(__name__)


async def ensure_platform_admin() -> None:
    email = (settings.PLATFORM_ADMIN_EMAIL or "").strip().lower()
    password = settings.PLATFORM_ADMIN_PASSWORD or ""
    if not email or not password:
        logger.warning(
            "PLATFORM_ADMIN_EMAIL and PLATFORM_ADMIN_PASSWORD are unset. "
            "Parent console login is unavailable."
        )
        return

    from src.database.connection import async_session_maker
    from src.database.models import PlatformAdmin

    async with async_session_maker() as session:
        existing = await session.execute(
            select(PlatformAdmin).where(PlatformAdmin.email == email)
        )
        if existing.scalar_one_or_none():
            return
        session.add(PlatformAdmin(
            email=email,
            password_hash=hash_password(password),
            full_name="Platform admin",
        ))
        await session.commit()
        logger.info("Platform admin created for %s", email)
