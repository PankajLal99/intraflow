"""
Configuration settings for Agent Orchestrator
"""

import os
import secrets
from pydantic_settings import BaseSettings
from typing import Literal


class Settings(BaseSettings):
    """Application settings"""
    
    # Application
    ENVIRONMENT: str = os.getenv("ENVIRONMENT", "production")
    PORT: int = int(os.getenv("PORT", "8000"))
    DEBUG: bool = os.getenv("DEBUG", "false").lower() == "true"
    
    # Database
    DATABASE_URL: str = os.getenv(
        "DATABASE_URL",
        "postgresql://whatsapp:whatsapp123@postgres:5432/whatsapp"
    )
    
    # Redis
    REDIS_URL: str = os.getenv("REDIS_URL", "redis://redis:6379")
    REDIS_QUEUE_NAME: str = "whatsapp_messages"
    
    # Security
    WEBHOOK_SECRET: str = os.getenv("WEBHOOK_SECRET", secrets.token_urlsafe(32))
    JWT_SECRET: str = os.getenv("JWT_SECRET", secrets.token_urlsafe(32))
    JWT_ALGORITHM: str = "HS256"
    JWT_EXPIRATION_HOURS: int = 24
    ALLOW_DEV_AUTH: bool = os.getenv("ALLOW_DEV_AUTH", "false").lower() == "true"
    MFA_ENCRYPTION_KEY: str = os.getenv("MFA_ENCRYPTION_KEY", "")
    MFA_MODE: Literal["off", "optional", "admin_required"] = os.getenv(
        "MFA_MODE",
        "admin_required" if os.getenv("ENVIRONMENT", "production") != "development" else "optional",
    )
    OPENWA_OTP_SESSION_ID: str = os.getenv("OPENWA_OTP_SESSION_ID", "intra-techno-solutions-pvt-ltd-wa")
    STORE_MEDIA_ON_DISK: bool = os.getenv("STORE_MEDIA_ON_DISK", "false").lower() == "true"
    STORE_WHATSAPP_CHATS: bool = os.getenv("STORE_WHATSAPP_CHATS", "false").lower() == "true"
    PLATFORM_ADMIN_EMAIL: str = os.getenv("PLATFORM_ADMIN_EMAIL", "")
    PLATFORM_ADMIN_PASSWORD: str = os.getenv("PLATFORM_ADMIN_PASSWORD", "")
    
    # OpenWA Configuration
    OPENWA_API_URL: str = os.getenv("OPENWA_API_URL", "http://openwa:2785/api")
    OPENWA_API_KEY: str = os.getenv("OPENWA_API_KEY", "")

    # Meta WhatsApp Cloud API Configuration
    META_WHATSAPP_TOKEN: str = os.getenv("META_WHATSAPP_TOKEN", "")
    META_WHATSAPP_PHONE_NUMBER_ID: str = os.getenv("META_WHATSAPP_PHONE_NUMBER_ID", "")
    META_WABA_ID: str = os.getenv("META_WABA_ID", "")
    META_WHATSAPP_VERIFY_TOKEN: str = os.getenv("META_WHATSAPP_VERIFY_TOKEN", "intraflow-meta-verify")
    META_WHATSAPP_API_VERSION: str = os.getenv("META_WHATSAPP_API_VERSION", "v23.0")
    
    # LLM Configuration
    OPENAI_API_KEY: str = os.getenv("OPENAI_API_KEY", "")
    OPENROUTER_API_KEY: str = os.getenv("OPENROUTER_API_KEY", "")
    OPENROUTER_BASE_URL: str = os.getenv("OPENROUTER_BASE_URL", "https://openrouter.ai/api/v1")
    ANTHROPIC_API_KEY: str = os.getenv("ANTHROPIC_API_KEY", "")
    GOOGLE_API_KEY: str = os.getenv("GOOGLE_API_KEY", "")
    
    LLM_PROVIDER: Literal["openai", "anthropic", "google", "ollama"] = os.getenv(
        "LLM_PROVIDER", "openai"
    )
    LLM_MODEL: str = os.getenv("LLM_MODEL", "openai/gpt-6-luna-20260922")
    LLM_TEMPERATURE: float = float(os.getenv("LLM_TEMPERATURE", "0.7"))
    MAX_TOKENS: int = int(os.getenv("MAX_TOKENS", "500"))
    
    # External APIs
    PRODUCT_API_URL: str = os.getenv("PRODUCT_API_URL", "")
    PRODUCT_API_KEY: str = os.getenv("PRODUCT_API_KEY", "")
    ORDER_API_URL: str = os.getenv("ORDER_API_URL", "")
    ORDER_API_KEY: str = os.getenv("ORDER_API_KEY", "")

    # Email notifications
    SMTP_HOST: str = os.getenv("SMTP_HOST", "")
    SMTP_PORT: int = int(os.getenv("SMTP_PORT", "587"))
    SMTP_USER: str = os.getenv("SMTP_USER", "")
    SMTP_PASSWORD: str = os.getenv("SMTP_PASSWORD", "")
    SMTP_FROM_EMAIL: str = os.getenv("SMTP_FROM_EMAIL", "noreply@intraflow.local")
    SUPPORT_EMAIL: str = os.getenv("SUPPORT_EMAIL", "info@intratechnosolutions.com")
    FRONTEND_ORIGINS: str = os.getenv("FRONTEND_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000,https://intraflow.in")
    
    # Rate Limiting
    RATE_LIMIT_PER_MINUTE: int = int(os.getenv("RATE_LIMIT_PER_MINUTE", "60"))
    MAX_RETRIES: int = int(os.getenv("MAX_RETRIES", "3"))
    
    class Config:
        env_file = ".env"
        case_sensitive = True
        extra = "ignore"


settings = Settings()
