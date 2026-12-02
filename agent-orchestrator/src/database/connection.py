"""
Database connection management
"""

import logging
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession, async_sessionmaker
from sqlalchemy.orm import declarative_base
from sqlalchemy.pool import NullPool
from src.config.settings import settings

logger = logging.getLogger(__name__)

DATABASE_URL = settings.DATABASE_URL.replace("postgresql://", "postgresql+asyncpg://")

_engine_kwargs = {"echo": settings.DEBUG}
if settings.ENVIRONMENT == "test":
    _engine_kwargs["poolclass"] = NullPool
else:
    _engine_kwargs.update({
        "pool_pre_ping": True,
        "pool_size": 10,
        "max_overflow": 20,
    })

engine = create_async_engine(DATABASE_URL, **_engine_kwargs)

async_session_maker = async_sessionmaker(
    engine,
    class_=AsyncSession,
    expire_on_commit=False
)

Base = declarative_base()


async def get_db() -> AsyncSession:
    """Get database session"""
    async with async_session_maker() as session:
        try:
            yield session
        finally:
            await session.close()


async def init_db():
    """Connect and create tables from the SQLAlchemy models."""
    from src.database.models import Base as ModelsBase

    async with engine.begin() as conn:
        await conn.run_sync(ModelsBase.metadata.create_all)
        await conn.execute(text(
            "ALTER TABLE tenants ADD COLUMN IF NOT EXISTS context JSONB NOT NULL DEFAULT '{}'::jsonb"
        ))
        await conn.execute(text(
            "ALTER TABLE tenants ALTER COLUMN context SET DEFAULT '{}'::jsonb"
        ))
        await conn.execute(text(
            "ALTER TABLE tenants ALTER COLUMN max_workflows DROP NOT NULL"
        ))
        await conn.execute(text(
            "ALTER TABLE tenants ALTER COLUMN max_messages_per_month DROP NOT NULL"
        ))
        logger.info("Database connection established")


async def close_db():
    """Close database connection"""
    await engine.dispose()
    logger.info("Database connection closed")
