"""Customer-scoped External API registry for workflows and AI agents."""

import re
import uuid
from typing import Any, Dict, List, Optional
from uuid import UUID

import httpx
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from src.auth.jwt import get_current_user
from src.database.connection import get_db
from src.database.models import Tenant

router = APIRouter(prefix="/apis", tags=["apis"])


class ApiCreateRequest(BaseModel):
    name: str
    url: str
    method: str = "GET"
    api_key: str = ""
    description: str = ""


class ApiTestRequest(BaseModel):
    query: str = "Apple"


def _slug_id(name: str) -> str:
    base = re.sub(r"[^a-z0-9]+", "-", (name or "").lower()).strip("-") or "api"
    return f"{base}-{uuid.uuid4().hex[:6]}"


@router.get("/")
async def list_tenant_apis(
    current_user: Dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> List[Dict[str, Any]]:
    """List external APIs registered for the signed-in customer workspace only."""
    tenant = await db.get(Tenant, UUID(current_user["tenant_id"]))
    if tenant is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workspace not found")
    ctx = dict(tenant.context or {})
    return list(ctx.get("apis") or [])


@router.post("/", status_code=status.HTTP_201_CREATED)
async def add_tenant_api(
    request: ApiCreateRequest,
    current_user: Dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Dict[str, Any]:
    """Register a new external API for the signed-in customer workspace."""
    if not request.name.strip() or not request.url.strip():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="name and url are required.")
    tenant = await db.get(Tenant, UUID(current_user["tenant_id"]))
    if tenant is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workspace not found")

    ctx = dict(tenant.context or {})
    apis = list(ctx.get("apis") or [])
    entry = {
        "id": _slug_id(request.name),
        "name": request.name.strip(),
        "url": request.url.strip(),
        "method": request.method.upper() if request.method.upper() in {"GET", "POST"} else "GET",
        "api_key": request.api_key.strip(),
        "description": request.description.strip(),
    }
    apis.append(entry)
    ctx["apis"] = apis
    tenant.context = ctx
    await db.commit()
    return entry


@router.delete("/{api_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_tenant_api(
    api_id: str,
    current_user: Dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Delete an external API from the signed-in customer workspace."""
    tenant = await db.get(Tenant, UUID(current_user["tenant_id"]))
    if tenant is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workspace not found")
    ctx = dict(tenant.context or {})
    apis = [item for item in (ctx.get("apis") or []) if item.get("id") != api_id]
    ctx["apis"] = apis
    tenant.context = ctx
    await db.commit()
    return None


@router.post("/{api_id}/test")
async def test_tenant_api(
    api_id: str,
    request: ApiTestRequest,
    current_user: Dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Dict[str, Any]:
    """Call one of this tenant's registered APIs with a sample query."""
    tenant = await db.get(Tenant, UUID(current_user["tenant_id"]))
    if tenant is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workspace not found")
    apis = list((tenant.context or {}).get("apis") or [])
    entry = next((item for item in apis if item.get("id") == api_id), None)
    if entry is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="API not found in this workspace")

    headers = {"Accept": "application/json"}
    if entry.get("api_key"):
        headers["Authorization"] = f"Bearer {entry['api_key']}"
    async with httpx.AsyncClient(timeout=10.0) as client:
        if entry.get("method") == "POST":
            resp = await client.post(entry["url"], json={"q": request.query}, headers=headers)
        else:
            resp = await client.get(entry["url"], params={"q": request.query}, headers=headers)
        resp.raise_for_status()
        return {"status": resp.status_code, "data": resp.json()}
