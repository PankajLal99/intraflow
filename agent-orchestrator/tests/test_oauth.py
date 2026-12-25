"""Security and flow tests for OAuth 2.1 (ChatGPT / Gemini MCP auto-connect)."""

import base64
import hashlib
from uuid import uuid4

import pytest
from httpx import AsyncClient

from src.main import app


def _pkce_pair():
    verifier = f"verifier_{uuid4().hex}_{uuid4().hex}_intraflow_pkce_secret"
    digest = hashlib.sha256(verifier.encode("ascii")).digest()
    challenge = base64.urlsafe_b64encode(digest).decode("ascii").rstrip("=")
    return verifier, challenge


@pytest.mark.asyncio
async def test_oauth_dcr_rejects_untrusted_redirect_uris():
    async with AsyncClient(app=app, base_url="http://test") as client:
        bad = await client.post(
            "/api/v1/oauth/register",
            json={
                "client_name": "Evil App",
                "redirect_uris": ["https://evil-attacker.example.com/steal"],
            },
        )
        assert bad.status_code == 400

        bad_js = await client.post(
            "/api/v1/oauth/register",
            json={
                "client_name": "XSS App",
                "redirect_uris": ["javascript:alert(1)"],
            },
        )
        assert bad_js.status_code == 400

        good = await client.post(
            "/api/v1/oauth/register",
            json={
                "client_name": "ChatGPT Connector",
                "redirect_uris": [
                    "https://chatgpt.com/connector_platform_oauth_redirect",
                    "https://gemini.google.com/oauth/callback",
                    "https://oauth-redirect.googleusercontent.com/r/user_bound_custom-mcp-a998d000cdce38226c215145",
                    "https://oauth-redirect-sandbox.googleusercontent.com/r/user_bound_custom-mcp-a998d000cdce38226c215145",
                    "https://oauth-redirect-test.googleusercontent.com/r/user_bound_custom-mcp-a998d000cdce38226c215145",
                ],
            },
        )
        assert good.status_code == 201
        assert good.json()["client_id"].startswith("if_mcp_")


@pytest.mark.asyncio
async def test_oauth_pkce_flow_single_use_and_revocation():
    email = f"oauth_{uuid4().hex[:8]}@example.com"
    password = "StrongPassword123!"
    verifier, challenge = _pkce_pair()
    redirect_uri = "https://chatgpt.com/connector_platform_oauth_redirect"

    async with AsyncClient(app=app, base_url="http://test") as client:
        # Register user first
        signup = await client.post(
            "/api/v1/auth/signup",
            json={
                "email": email,
                "password": password,
                "tenant_name": "OAuth Test Biz",
                "plan": "starter",
            },
        )
        assert signup.status_code in (200, 201)

        # Register OAuth client
        reg = await client.post(
            "/api/v1/oauth/register",
            json={"client_name": "ChatGPT", "redirect_uris": [redirect_uri]},
        )
        assert reg.status_code == 201
        client_id = reg.json()["client_id"]

        # Reject plain PKCE
        plain_res = await client.post(
            "/api/v1/oauth/authorize",
            json={
                "client_id": client_id,
                "redirect_uri": redirect_uri,
                "code_challenge": challenge,
                "code_challenge_method": "plain",
                "email": email,
                "password": password,
            },
        )
        assert plain_res.status_code == 400

        # Reject wrong password
        wrong_pw = await client.post(
            "/api/v1/oauth/authorize",
            json={
                "client_id": client_id,
                "redirect_uri": redirect_uri,
                "code_challenge": challenge,
                "code_challenge_method": "S256",
                "email": email,
                "password": "WrongPassword!",
            },
        )
        assert wrong_pw.status_code == 401

        # Reject email mismatch when require_email_match=True
        mismatch = await client.post(
            "/api/v1/oauth/authorize",
            json={
                "client_id": client_id,
                "redirect_uri": redirect_uri,
                "code_challenge": challenge,
                "code_challenge_method": "S256",
                "expected_email": "other@example.com",
                "require_email_match": True,
                "email": email,
                "password": password,
            },
        )
        assert mismatch.status_code == 403

        # Valid authorization
        auth = await client.post(
            "/api/v1/oauth/authorize",
            json={
                "client_id": client_id,
                "redirect_uri": redirect_uri,
                "code_challenge": challenge,
                "code_challenge_method": "S256",
                "expected_email": email,
                "require_email_match": True,
                "email": email,
                "password": password,
                "state": "xyz123",
            },
        )
        assert auth.status_code == 200
        code = auth.json()["code"]
        assert auth.json()["state"] == "xyz123"

        # Wrong PKCE verifier fails (and consumes single-use code!)
        bad_tok = await client.post(
            "/api/v1/oauth/token",
            data={
                "grant_type": "authorization_code",
                "code": code,
                "code_verifier": "wrong_verifier_" + "a" * 40,
                "client_id": client_id,
                "redirect_uri": redirect_uri,
            },
        )
        assert bad_tok.status_code == 400

        # Replaying the same code fails
        replay = await client.post(
            "/api/v1/oauth/token",
            data={
                "grant_type": "authorization_code",
                "code": code,
                "code_verifier": verifier,
                "client_id": client_id,
                "redirect_uri": redirect_uri,
            },
        )
        assert replay.status_code == 400

        # Issue a fresh code and exchange properly
        auth2 = await client.post(
            "/api/v1/oauth/authorize",
            json={
                "client_id": client_id,
                "redirect_uri": redirect_uri,
                "code_challenge": challenge,
                "code_challenge_method": "S256",
                "email": email,
                "password": password,
            },
        )
        assert auth2.status_code == 200
        tok = await client.post(
            "/api/v1/oauth/token",
            data={
                "grant_type": "authorization_code",
                "code": auth2.json()["code"],
                "code_verifier": verifier,
                "client_id": client_id,
                "redirect_uri": redirect_uri,
            },
        )
        assert tok.status_code == 200
        tokens = tok.json()
        access_token = tokens["access_token"]
        refresh_token = tokens["refresh_token"]

        # Refresh token cannot be used as Bearer access token
        ref_try = await client.get(
            "/api/v1/workflows/",
            headers={"Authorization": f"Bearer {refresh_token}"},
        )
        assert ref_try.status_code == 401

        # Access token works on IntraFlow API
        ok_wf = await client.get(
            "/api/v1/workflows/",
            headers={"Authorization": f"Bearer {access_token}"},
        )
        assert ok_wf.status_code == 200

        # Revoke token -> immediately rejected
        rev = await client.post("/api/v1/oauth/revoke", json={"token": access_token})
        assert rev.status_code == 200
        after_rev = await client.get(
            "/api/v1/workflows/",
            headers={"Authorization": f"Bearer {access_token}"},
        )
        assert after_rev.status_code == 401


@pytest.mark.asyncio
async def test_custom_onboarding_context_update_and_progress():
    email = f"custom_{uuid4().hex[:8]}@example.com"
    password = "StrongPassword123!"
    async with AsyncClient(app=app, base_url="http://test") as client:
        signup = await client.post(
            "/api/v1/auth/signup",
            json={
                "email": email,
                "password": password,
                "tenant_name": "Custom Biz",
                "plan": "starter",
            },
        )
        assert signup.status_code in (200, 201)
        headers = {"Authorization": f"Bearer {signup.json()['access_token']}"}

        # Apply custom use case
        applied = await client.post(
            "/api/v1/use-cases/apply",
            json={
                "use_case": "custom",
                "add_samples": False,
                "use_case_name": "Custom Bakery",
                "business_description": "Artisan cakes and pastries",
            },
            headers=headers,
        )
        assert applied.status_code == 200
        assert applied.json()["use_case"] == "custom"
        assert applied.json()["use_case_name"] == "Custom Bakery"

        # Update full business context & parent guidelines via MCP-backed endpoint
        updated = await client.put(
            "/api/v1/use-cases/context",
            json={
                "business_description": "Custom cakes, cupcakes, and same-day Bhopal delivery",
                "tone": "Warm and friendly",
                "steer": "I can help with cake orders, flavors, and delivery.",
                "allowed_topics": ["cakes", "flavors", "delivery"],
                "blocked_topics": ["politics", "coding"],
                "parent_guard_mode": "strict_inline_llm",
            },
            headers=headers,
        )
        assert updated.status_code == 200
        data = updated.json()
        assert data["allowed_topics"] == ["cakes", "flavors", "delivery"]
        assert data["blocked_topics"] == ["politics", "coding"]
        assert data["parent_guard_mode"] == "strict_inline_llm"

        # Progress endpoint reports next step
        prog = await client.get("/api/v1/use-cases/progress", headers=headers)
        assert prog.status_code == 200
        assert prog.json()["workspace_name"] == "Custom Biz"
        assert len(prog.json()["steps"]) == 5
        assert "OpenWA" in prog.json()["next_step"]
