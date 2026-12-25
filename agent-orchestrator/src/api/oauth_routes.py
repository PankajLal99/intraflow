"""OAuth 2.1 Authorization Server for ChatGPT, Gemini, and MCP clients (PKCE S256 + DCR)."""

from __future__ import annotations

import asyncio
import base64
import hashlib
import hmac
import json
import logging
import os
import secrets
import time
from datetime import timedelta
from typing import Any, Dict, List, Optional
from urllib.parse import urlparse
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm.attributes import flag_modified

from src.auth.jwt import create_access_token, verify_token
from src.auth.password import verify_password
from src.config.settings import settings
from src.database.connection import get_db
from src.database.models import Tenant, TenantStatus, TenantUser, UserStatus
from src.services.auth_rate_limit import enforce_auth_rate_limit
from src.services.queue_service import get_redis

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/oauth", tags=["oauth"])
optional_bearer = HTTPBearer(auto_error=False)

# In-memory fallback for unit tests or environments without Redis
_MEM_CODES: Dict[str, tuple[float, dict]] = {}
_MEM_CLIENTS: Dict[str, dict] = {}
_MEM_LOCK = asyncio.Lock()

AUTH_CODE_TTL_SECONDS = 300
ACCESS_TOKEN_TTL_DAYS = 30
REFRESH_TOKEN_TTL_DAYS = 90
SUPPORTED_SCOPES = ["mcp:workflows", "mcp:openwa", "mcp:analytics"]

# Trusted AI connector redirect hosts (anti-open-redirect / anti-phishing)
TRUSTED_REDIRECT_HOSTS = {
    "chatgpt.com",
    "chat.openai.com",
    "platform.openai.com",
    "gemini.google.com",
    "aistudio.google.com",
    "makersuite.google.com",
    "oauth-redirect.googleusercontent.com",
    "oauth-redirect-sandbox.googleusercontent.com",
    "oauth-redirect-test.googleusercontent.com",
    "claude.ai",
    "vscode.dev",
    "intraflow.in",
    "localhost",
    "127.0.0.1",
}
TRUSTED_NATIVE_SCHEMES = {"cursor", "vscode", "antigravity"}


def _public_frontend_url() -> str:
    return os.getenv("FRONTEND_PUBLIC_URL", "https://intraflow.in").rstrip("/")


def _public_api_url() -> str:
    return os.getenv("INTRAFLOW_PUBLIC_API_URL", "https://api.intraflow.in").rstrip("/")


def _public_mcp_url() -> str:
    return os.getenv("MCP_PUBLIC_URL", "https://mcp.intraflow.in").rstrip("/")


def is_allowed_redirect_uri(uri: str) -> bool:
    """Allow only trusted AI connector HTTPS origins, localhost, or known IDE schemes."""
    raw = (uri or "").strip()
    if not raw or len(raw) > 512:
        return False
    parsed = urlparse(raw)
    scheme = (parsed.scheme or "").lower()
    host = (parsed.hostname or "").lower()
    if scheme in TRUSTED_NATIVE_SCHEMES:
        return True
    if scheme == "http" and host in {"localhost", "127.0.0.1"}:
        return True
    if scheme == "https" and host in TRUSTED_REDIRECT_HOSTS:
        return True
    extra = os.getenv("OAUTH_EXTRA_REDIRECT_HOSTS", "")
    for item in extra.split(","):
        if item.strip().lower() and host == item.strip().lower() and scheme == "https":
            return True
    return False


async def _store_set(prefix: str, key: str, payload: dict, ttl_seconds: int) -> None:
    full_key = f"{prefix}:{key}"
    try:
        redis = await get_redis()
        await redis.set(full_key, json.dumps(payload), ex=ttl_seconds)
        return
    except Exception:
        pass
    async with _MEM_LOCK:
        if prefix == "oauth_code":
            _MEM_CODES[full_key] = (time.time() + ttl_seconds, payload)
        else:
            _MEM_CLIENTS[full_key] = payload


async def _store_get(prefix: str, key: str) -> Optional[dict]:
    full_key = f"{prefix}:{key}"
    try:
        redis = await get_redis()
        raw = await redis.get(full_key)
        if raw:
            return json.loads(raw)
    except Exception:
        pass
    async with _MEM_LOCK:
        if prefix == "oauth_code":
            item = _MEM_CODES.get(full_key)
            if not item:
                return None
            exp, payload = item
            if exp < time.time():
                _MEM_CODES.pop(full_key, None)
                return None
            return payload
        return _MEM_CLIENTS.get(full_key)


async def _consume_code(code: str) -> Optional[dict]:
    """Single-use atomic read-and-delete for authorization codes."""
    code_hash = hashlib.sha256(code.encode("utf-8")).hexdigest()
    full_key = f"oauth_code:{code_hash}"
    try:
        redis = await get_redis()
        raw = await redis.getdel(full_key)
        if raw:
            return json.loads(raw)
    except Exception:
        pass
    async with _MEM_LOCK:
        item = _MEM_CODES.pop(full_key, None)
        if not item:
            return None
        exp, payload = item
        if exp < time.time():
            return None
        return payload


def _verify_pkce_s256(code_verifier: str, code_challenge: str) -> bool:
    if not code_verifier or not code_challenge:
        return False
    if len(code_verifier) < 43 or len(code_verifier) > 128:
        return False
    digest = hashlib.sha256(code_verifier.encode("ascii")).digest()
    computed = base64.urlsafe_b64encode(digest).decode("ascii").rstrip("=")
    return hmac.compare_digest(computed, code_challenge)


class RegisterClientRequest(BaseModel):
    client_name: str = Field(default="MCP AI Client", max_length=120)
    redirect_uris: List[str] = Field(min_length=1, max_length=10)
    grant_types: List[str] = Field(default_factory=lambda: ["authorization_code", "refresh_token"])
    response_types: List[str] = Field(default_factory=lambda: ["code"])
    token_endpoint_auth_method: str = Field(default="none")


class AuthorizeRequest(BaseModel):
    client_id: str
    redirect_uri: str
    code_challenge: str
    code_challenge_method: str = "S256"
    state: str = ""
    scope: str = "mcp:workflows mcp:openwa"
    expected_email: Optional[str] = None
    require_email_match: bool = False
    email: Optional[str] = None
    password: Optional[str] = None


class RevokeRequest(BaseModel):
    token: str


@router.get("/.well-known/oauth-authorization-server")
async def oauth_metadata():
    """RFC 8414 OAuth 2.1 Authorization Server Metadata."""
    api_url = _public_api_url()
    frontend_url = _public_frontend_url()
    mcp_url = _public_mcp_url()
    return {
        "issuer": mcp_url,
        "authorization_endpoint": f"{frontend_url}/oauth/authorize",
        "token_endpoint": f"{api_url}/api/v1/oauth/token",
        "registration_endpoint": f"{api_url}/api/v1/oauth/register",
        "revocation_endpoint": f"{api_url}/api/v1/oauth/revoke",
        "scopes_supported": SUPPORTED_SCOPES,
        "response_types_supported": ["code"],
        "grant_types_supported": ["authorization_code", "refresh_token"],
        "token_endpoint_auth_methods_supported": ["none", "client_secret_post"],
        "code_challenge_methods_supported": ["S256"],
    }


@router.post("/register", status_code=status.HTTP_201_CREATED)
async def register_client(request: Request, body: RegisterClientRequest):
    """RFC 7591 Dynamic Client Registration with strict redirect_uri allowlist."""
    await enforce_auth_rate_limit(request, body.client_name, "oauth_register", limit=30, window=300)
    for uri in body.redirect_uris:
        if not is_allowed_redirect_uri(uri):
            logger.warning("OAuth DCR rejected redirect_uri=%s client_name=%s", uri, body.client_name)
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Redirect URI is not on the trusted AI connector allowlist: {uri}",
            )

    client_id = f"if_mcp_{secrets.token_urlsafe(16)}"
    client_secret = ""
    if body.token_endpoint_auth_method == "client_secret_post":
        client_secret = secrets.token_urlsafe(32)

    record = {
        "client_id": client_id,
        "client_name": body.client_name.strip() or "MCP AI Client",
        "redirect_uris": body.redirect_uris,
        "grant_types": body.grant_types,
        "response_types": body.response_types,
        "token_endpoint_auth_method": body.token_endpoint_auth_method,
        "client_secret_hash": hashlib.sha256(client_secret.encode("utf-8")).hexdigest() if client_secret else "",
        "created_at": int(time.time()),
    }
    await _store_set("oauth_client", client_id, record, ttl_seconds=86400 * 90)

    response: Dict[str, Any] = {
        "client_id": client_id,
        "client_name": record["client_name"],
        "redirect_uris": record["redirect_uris"],
        "grant_types": record["grant_types"],
        "response_types": record["response_types"],
        "token_endpoint_auth_method": record["token_endpoint_auth_method"],
    }
    if client_secret:
        response["client_secret"] = client_secret
    return response


@router.get("/client/{client_id}")
async def get_client_info(client_id: str):
    """Return safe client metadata for the OAuth consent screen."""
    client = await _store_get("oauth_client", client_id)
    if client:
        return {
            "client_id": client["client_id"],
            "client_name": client.get("client_name") or "AI Assistant",
            "redirect_uris": client.get("redirect_uris") or [],
            "trusted": True,
        }
    # Allow well-known static connector IDs (e.g. chatgpt, gemini) if redirect_uri is validated at authorize
    return {
        "client_id": client_id,
        "client_name": client_id,
        "redirect_uris": [],
        "trusted": False,
    }


@router.post("/authorize")
async def authorize_mcp(
    request: Request,
    body: AuthorizeRequest,
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(optional_bearer),
    db: AsyncSession = Depends(get_db),
):
    """Issue a single-use PKCE authorization code after verifying a registered IntraFlow user."""
    if body.code_challenge_method.upper() != "S256" or len(body.code_challenge.strip()) < 32:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="PKCE S256 code_challenge is required for OAuth security.",
        )

    if not is_allowed_redirect_uri(body.redirect_uri):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Untrusted redirect_uri rejected.",
        )

    registered_client = await _store_get("oauth_client", body.client_id)
    if registered_client and body.redirect_uri not in (registered_client.get("redirect_uris") or []):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="redirect_uri does not match registered client.",
        )

    user: Optional[TenantUser] = None
    tenant: Optional[Tenant] = None

    # Path A: User is already signed in to IntraFlow in the browser
    if credentials and credentials.credentials:
        payload = verify_token(credentials.credentials)
        if payload.get("scope") == "platform":
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Tenant user login required.")
        user = await db.get(TenantUser, UUID(str(payload["user_id"])))
        tenant = await db.get(Tenant, UUID(str(payload["tenant_id"])))
        if (
            user is None
            or tenant is None
            or user.tenant_id != tenant.id
            or int(payload.get("token_version", 0)) != int(user.token_version or 0)
        ):
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Session expired. Sign in again.")

    # Path B: User entered their IntraFlow email & password on the OAuth consent page
    elif body.email and body.password:
        email = body.email.strip().lower()
        await enforce_auth_rate_limit(request, email, "oauth_login", limit=10, window=300)
        res = await db.execute(select(TenantUser).where(TenantUser.email == email))
        user = res.scalar_one_or_none()
        if user is None or not verify_password(body.password, user.password_hash):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid IntraFlow email or password. Register first if you do not have an account.",
            )
        tenant = await db.get(Tenant, user.tenant_id)
    else:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Sign in with your IntraFlow email and password to authorize.",
        )

    if user is None or tenant is None or user.status != UserStatus.ACTIVE or tenant.status != TenantStatus.ACTIVE:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Your IntraFlow account or workspace is not active.",
        )

    if body.require_email_match and body.expected_email:
        if user.email.strip().lower() != body.expected_email.strip().lower():
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Email mismatch: signed in as {user.email}, expected {body.expected_email}.",
            )

    raw_code = f"if_code_{secrets.token_urlsafe(32)}"
    code_hash = hashlib.sha256(raw_code.encode("utf-8")).hexdigest()
    await _store_set(
        "oauth_code",
        code_hash,
        {
            "user_id": str(user.id),
            "tenant_id": str(tenant.id),
            "email": user.email,
            "role": user.role.value if hasattr(user.role, "value") else str(user.role),
            "token_version": int(user.token_version or 0),
            "client_id": body.client_id,
            "redirect_uri": body.redirect_uri,
            "code_challenge": body.code_challenge.strip(),
            "scope": body.scope.strip() or "mcp:workflows mcp:openwa",
        },
        ttl_seconds=AUTH_CODE_TTL_SECONDS,
    )

    return {
        "code": raw_code,
        "state": body.state,
        "redirect_uri": body.redirect_uri,
        "workspace_name": tenant.name,
        "email": user.email,
    }


@router.post("/token")
async def exchange_token(request: Request, db: AsyncSession = Depends(get_db)):
    """Exchange a PKCE authorization code or refresh token for a workspace-scoped MCP JWT."""
    content_type = (request.headers.get("content-type") or "").lower()
    if "application/json" in content_type:
        data = await request.json()
    else:
        form = await request.form()
        data = dict(form)

    grant_type = str(data.get("grant_type") or "").strip()

    if grant_type == "authorization_code":
        code = str(data.get("code") or "").strip()
        code_verifier = str(data.get("code_verifier") or "").strip()
        client_id = str(data.get("client_id") or "").strip()
        redirect_uri = str(data.get("redirect_uri") or "").strip()

        if not code:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Missing authorization code.")

        code_record = await _consume_code(code)
        if not code_record:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid or expired authorization code.")

        if client_id and code_record["client_id"] != client_id:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="client_id mismatch.")
        if redirect_uri and code_record["redirect_uri"] != redirect_uri:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="redirect_uri mismatch.")
        if not _verify_pkce_s256(code_verifier, code_record["code_challenge"]):
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="PKCE code_verifier verification failed.")

        # Verify user & tenant are still active
        user = await db.get(TenantUser, UUID(code_record["user_id"]))
        tenant = await db.get(Tenant, UUID(code_record["tenant_id"]))
        if (
            user is None
            or tenant is None
            or user.status != UserStatus.ACTIVE
            or tenant.status != TenantStatus.ACTIVE
            or int(user.token_version or 0) != int(code_record["token_version"])
        ):
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Account is no longer active.")

        jti = secrets.token_hex(12)
        claims = {
            "user_id": str(user.id),
            "tenant_id": str(tenant.id),
            "email": user.email,
            "role": code_record["role"],
            "token_version": int(user.token_version or 0),
            "token_type": "mcp_oauth",
            "client_id": code_record["client_id"],
            "jti": jti,
        }
        access_token = create_access_token(claims, expires_delta=timedelta(days=ACCESS_TOKEN_TTL_DAYS))
        refresh_token = create_access_token(
            {**claims, "token_type": "mcp_oauth_refresh"},
            expires_delta=timedelta(days=REFRESH_TOKEN_TTL_DAYS),
        )
        return {
            "access_token": access_token,
            "refresh_token": refresh_token,
            "token_type": "Bearer",
            "expires_in": ACCESS_TOKEN_TTL_DAYS * 86400,
            "scope": code_record["scope"],
        }

    if grant_type == "refresh_token":
        raw_refresh = str(data.get("refresh_token") or "").strip()
        if not raw_refresh:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Missing refresh_token.")
        payload = verify_token(raw_refresh)
        if payload.get("token_type") != "mcp_oauth_refresh":
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid refresh token type.")

        user = await db.get(TenantUser, UUID(str(payload["user_id"])))
        tenant = await db.get(Tenant, UUID(str(payload["tenant_id"])))
        if (
            user is None
            or tenant is None
            or user.status != UserStatus.ACTIVE
            or tenant.status != TenantStatus.ACTIVE
            or int(user.token_version or 0) != int(payload.get("token_version", 0))
        ):
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Session revoked.")

        revoked = set(((tenant.context or {}).get("revoked_mcp_jtis") or []))
        if payload.get("jti") in revoked:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Refresh token has been revoked.")

        new_jti = secrets.token_hex(12)
        new_claims = {
            "user_id": str(user.id),
            "tenant_id": str(tenant.id),
            "email": user.email,
            "role": user.role.value if hasattr(user.role, "value") else str(user.role),
            "token_version": int(user.token_version or 0),
            "token_type": "mcp_oauth",
            "client_id": payload.get("client_id", ""),
            "jti": new_jti,
        }
        return {
            "access_token": create_access_token(new_claims, expires_delta=timedelta(days=ACCESS_TOKEN_TTL_DAYS)),
            "refresh_token": create_access_token(
                {**new_claims, "token_type": "mcp_oauth_refresh"},
                expires_delta=timedelta(days=REFRESH_TOKEN_TTL_DAYS),
            ),
            "token_type": "Bearer",
            "expires_in": ACCESS_TOKEN_TTL_DAYS * 86400,
            "scope": "mcp:workflows mcp:openwa",
        }

    raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=f"Unsupported grant_type: {grant_type}")


@router.post("/revoke")
async def revoke_oauth_token(body: RevokeRequest, db: AsyncSession = Depends(get_db)):
    """Revoke an OAuth access or refresh token by jti (RFC 7009)."""
    try:
        payload = verify_token(body.token)
    except HTTPException:
        return {"ok": True}

    jti = payload.get("jti")
    tenant_id = payload.get("tenant_id")
    if jti and tenant_id:
        tenant = await db.get(Tenant, UUID(str(tenant_id)))
        if tenant is not None:
            ctx = dict(tenant.context or {})
            revoked = list(ctx.get("revoked_mcp_jtis") or [])
            if jti not in revoked:
                revoked.append(jti)
            ctx["revoked_mcp_jtis"] = revoked[-200:]
            tenant.context = ctx
            flag_modified(tenant, "context")
            await db.commit()
    return {"ok": True}
