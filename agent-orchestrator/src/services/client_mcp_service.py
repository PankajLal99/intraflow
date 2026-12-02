"""Universal Client MCP connector & signed context JWT issuer for wrapping external projects."""

import hashlib
import json
import logging
import time
import uuid
from typing import Any, Dict, List, Optional

import httpx
import jwt

logger = logging.getLogger(__name__)


def canonical_arguments_sha256(arguments: Dict[str, Any]) -> str:
    """Compute lowercase SHA-256 of canonical UTF-8 JSON arguments for MCP write confirmations."""
    canonical = json.dumps(arguments, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def mint_client_mcp_jwt(
    *,
    secret: str,
    tenant_id: str,
    issuer: str = "intraflow",
    audience: str = "inventory-manager-mcp",
    subject: str,
    phone: str = "",
    verified: bool = True,
    chat_type: str = "private",
    group_id: Optional[str] = None,
    group_verified: bool = False,
    is_customer: bool = False,
    customer_id: Optional[str] = None,
    customer_name: Optional[str] = None,
    category: Optional[str] = None,
    party_customer_id: Optional[int] = None,
    credit_customer_id: Optional[int] = None,
    store_id: Optional[int] = None,
    permissions: Optional[List[str]] = None,
    confirmation: Optional[Dict[str, Any]] = None,
    ttl_seconds: int = 240,
) -> str:
    """Issue a short-lived HS256 identity/context JWT for a Client MCP server."""
    raw_digits = "".join(ch for ch in (phone or "") if ch.isdigit())
    e164_phone = f"+{raw_digits}" if 8 <= len(raw_digits) <= 15 and not raw_digits.startswith("0") else "+919183635300"
    now = int(time.time())
    payload: Dict[str, Any] = {
        "iss": issuer,
        "aud": audience,
        "sub": subject,
        "tenant_id": tenant_id,
        "iat": now,
        "exp": now + min(max(ttl_seconds, 30), 300),
        "phone": e164_phone,
        "verified": verified,
        "chat_type": chat_type,
        "group_verified": group_verified,
        "is_customer": is_customer,
        "permissions": permissions or ["products"],
    }
    if group_id:
        payload["group_id"] = group_id
    if customer_id:
        payload["customer_id"] = customer_id
    if customer_name:
        payload["customer_name"] = customer_name
    if category:
        payload["category"] = category
    if party_customer_id is not None:
        payload["party_customer_id"] = party_customer_id
    if credit_customer_id is not None:
        payload["credit_customer_id"] = credit_customer_id
    if store_id is not None:
        payload["store_id"] = store_id
    if confirmation is not None:
        payload["confirmation"] = confirmation
    return jwt.encode(payload, secret, algorithm="HS256")


class ClientMCPClient:
    """Stateless Streamable HTTP MCP client for calling any wrapped project's MCP tools."""

    def __init__(self, mcp_url: str, bearer_token: str, timeout: float = 20.0):
        self.mcp_url = mcp_url.rstrip("/")
        self.bearer_token = bearer_token
        self.timeout = timeout

    async def _rpc(self, method: str, params: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
        headers = {
            "Authorization": f"Bearer {self.bearer_token}",
            "Content-Type": "application/json",
            "Accept": "application/json, text/event-stream",
        }
        body = {
            "jsonrpc": "2.0",
            "id": str(uuid.uuid4()),
            "method": method,
            "params": params or {},
        }
        async with httpx.AsyncClient(timeout=self.timeout) as client:
            resp = await client.post(self.mcp_url, json=body, headers=headers)
            resp.raise_for_status()
            data = resp.json()
        if "error" in data:
            raise RuntimeError(f"MCP error: {data['error']}")
        return data.get("result") or {}

    async def list_tools(self) -> List[Dict[str, Any]]:
        result = await self._rpc("tools/list")
        return list(result.get("tools") or [])

    async def call_tool(self, name: str, arguments: Optional[Dict[str, Any]] = None) -> Any:
        result = await self._rpc("tools/call", {"name": name, "arguments": arguments or {}})
        if result.get("structuredContent") is not None:
            return result["structuredContent"]
        content = result.get("content") or []
        texts = [c.get("text", "") for c in content if isinstance(c, dict) and c.get("text")]
        if len(texts) == 1:
            try:
                return json.loads(texts[0])
            except Exception:
                return texts[0]
        return "\n".join(texts) if texts else result
