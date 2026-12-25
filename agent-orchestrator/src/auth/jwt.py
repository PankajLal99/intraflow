"""
JWT token management
"""

import logging
from datetime import datetime, timedelta
from typing import Optional, Dict, Any
from jose import JWTError, jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from src.config.settings import settings

logger = logging.getLogger(__name__)

security = HTTPBearer()


def create_access_token(data: Dict[str, Any], expires_delta: Optional[timedelta] = None) -> str:
    """Create JWT access token"""
    to_encode = data.copy()
    
    if expires_delta:
        expire = datetime.utcnow() + expires_delta
    else:
        expire = datetime.utcnow() + timedelta(hours=settings.JWT_EXPIRATION_HOURS)
    
    to_encode.update({"exp": expire, "iat": datetime.utcnow()})
    
    encoded_jwt = jwt.encode(
        to_encode,
        settings.JWT_SECRET,
        algorithm=settings.JWT_ALGORITHM
    )
    
    return encoded_jwt


def verify_token(token: str) -> Dict[str, Any]:
    """Verify and decode JWT token"""
    try:
        payload = jwt.decode(
            token,
            settings.JWT_SECRET,
            algorithms=[settings.JWT_ALGORITHM]
        )
        return payload
    except JWTError as e:
        logger.error(f"JWT verification failed: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Could not validate credentials",
            headers={"WWW-Authenticate": "Bearer"},
        )


async def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security)
) -> Dict[str, Any]:
    """Get current user from JWT token"""
    token = credentials.credentials
    payload = verify_token(token)
    
    if payload.get("scope") == "platform":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token payload"
        )

    user_id = payload.get("user_id")
    tenant_id = payload.get("tenant_id")
    
    if not user_id or not tenant_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token payload"
        )

    if payload.get("token_type") == "mcp_oauth_refresh":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Refresh token cannot be used as a Bearer access token",
        )

    if payload.get("token_type") in {"mcp_api_key", "mcp_oauth"}:
        jti = payload.get("jti")
        if not jti:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid MCP token",
            )
        from uuid import UUID
        from src.database.connection import async_session_maker
        from src.database.models import Tenant

        async with async_session_maker() as session:
            tenant = await session.get(Tenant, UUID(str(tenant_id)))
            revoked = set(((tenant.context if tenant else None) or {}).get("revoked_mcp_jtis") or [])
            if tenant is None or jti in revoked:
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="MCP token has been revoked",
                )

    from uuid import UUID
    from src.database.connection import async_session_maker
    from src.database.models import Tenant, TenantUser, TenantStatus, UserStatus

    async with async_session_maker() as session:
        user = await session.get(TenantUser, UUID(str(user_id)))
        tenant = await session.get(Tenant, UUID(str(tenant_id)))
        expected_version = int(payload.get("token_version", 0))
        if (
            user is None
            or tenant is None
            or user.tenant_id != tenant.id
            or user.status != UserStatus.ACTIVE
            or tenant.status != TenantStatus.ACTIVE
            or expected_version != int(user.token_version or 0)
        ):
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Session is no longer active")

    return {
        "user_id": user_id,
        "tenant_id": tenant_id,
        "email": payload.get("email"),
        "role": payload.get("role"),
        "impersonated_by": payload.get("impersonated_by"),
        "token_type": payload.get("token_type"),
    }


async def get_platform_admin(
    credentials: HTTPAuthorizationCredentials = Depends(security)
) -> Dict[str, Any]:
    """Get the parent-console admin from a platform JWT."""
    payload = verify_token(credentials.credentials)
    admin_id = payload.get("admin_id")
    if payload.get("scope") != "platform" or not admin_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Platform login required",
        )
    from uuid import UUID
    from src.database.connection import async_session_maker
    from src.database.models import PlatformAdmin

    async with async_session_maker() as session:
        admin = await session.get(PlatformAdmin, UUID(str(admin_id)))
        expected_version = int(payload.get("token_version", 0))
        if admin is None or expected_version != int(admin.token_version or 0):
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Platform session is no longer active")
        if settings.MFA_MODE == "admin_required" and not admin.mfa_enabled:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Enroll authenticator 2FA before using the admin console.")
    return {
        "admin_id": admin_id,
        "email": payload.get("email"),
    }


async def get_platform_admin_enrollment(
    credentials: HTTPAuthorizationCredentials = Depends(security)
) -> Dict[str, Any]:
    """Allow a password-authenticated admin to view and complete MFA enrollment."""
    payload = verify_token(credentials.credentials)
    admin_id = payload.get("admin_id")
    if payload.get("scope") != "platform" or not admin_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Platform login required",
        )
    from uuid import UUID
    from src.database.connection import async_session_maker
    from src.database.models import PlatformAdmin

    async with async_session_maker() as session:
        admin = await session.get(PlatformAdmin, UUID(str(admin_id)))
        expected_version = int(payload.get("token_version", 0))
        if admin is None or expected_version != int(admin.token_version or 0):
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Platform session is no longer active")
    return {"admin_id": admin_id, "email": payload.get("email")}


def require_tenant_roles(*allowed: str):
    async def dependency(current_user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
        if current_user.get("role") not in allowed:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Owner or admin access required")
        return current_user
    return dependency
