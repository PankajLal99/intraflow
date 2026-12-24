"""
End-to-End API Tests
Tests complete user workflows from signup to workflow execution
"""
import pytest
import asyncio
from uuid import uuid4
from httpx import AsyncClient
from fastapi import status

from src.main import app


def _unique_email(prefix: str) -> str:
    return f"{prefix}_{uuid4().hex[:8]}@example.com"


class TestUserJourney:
    """Test complete user journey"""
    
    @pytest.mark.asyncio
    async def test_complete_user_workflow(self):
        """Test complete workflow: signup → login → create workflow → execute"""
        async with AsyncClient(app=app, base_url="http://test", follow_redirects=True) as client:
            # Step 1: Signup
            signup_data = {
                "email": _unique_email("e2e_test"),
                "password": "SecurePassword123!@#",
                "tenant_name": "E2E Test Company",
                "plan": "starter"
            }
            
            signup_response = await client.post(
                "/api/v1/auth/signup",
                json=signup_data
            )
            
            assert signup_response.status_code in [status.HTTP_200_OK, status.HTTP_201_CREATED]
            signup_json = signup_response.json()
            assert "access_token" in signup_json
            assert "tenant" in signup_json and "id" in signup_json["tenant"]
            
            token = signup_json["access_token"]
            tenant_id = signup_json["tenant"]["id"]
            
            # Step 2: Verify authentication works
            headers = {"Authorization": f"Bearer {token}"}
            
            # Step 3: Create a workflow
            workflow_data = {
                "name": "E2E Test Workflow",
                "description": "Automated test workflow",
                "definition": {
                    "nodes": [
                        {"id": "start", "type": "trigger", "data": {"label": "Start"}},
                        {"id": "msg1", "type": "message", "data": {"message": "Hello World!"}}
                    ],
                    "edges": [{"source": "start", "target": "msg1"}],
                    "variables": {}
                }
            }
            
            create_workflow_response = await client.post(
                "/api/v1/workflows",
                headers=headers,
                json=workflow_data
            )
            
            assert create_workflow_response.status_code in [status.HTTP_200_OK, status.HTTP_201_CREATED]
            workflow = create_workflow_response.json()
            assert workflow["name"] == "E2E Test Workflow"
            assert "id" in workflow
            
            workflow_id = workflow["id"]
            
            # Step 4: List workflows
            list_response = await client.get(
                "/api/v1/workflows",
                headers=headers
            )
            
            assert list_response.status_code == status.HTTP_200_OK
            workflows = list_response.json()
            assert len(workflows) >= 1
            assert any(w["id"] == workflow_id for w in workflows)
            
            # Step 5: Get workflow details
            get_response = await client.get(
                f"/api/v1/workflows/{workflow_id}",
                headers=headers
            )
            
            assert get_response.status_code == status.HTTP_200_OK
            workflow_details = get_response.json()
            assert workflow_details["id"] == workflow_id
            assert workflow_details["name"] == "E2E Test Workflow"
            
            # Step 6: Update workflow
            update_data = {
                "name": "E2E Test Workflow Updated",
                "description": "Updated description"
            }
            
            update_response = await client.put(
                f"/api/v1/workflows/{workflow_id}",
                headers=headers,
                json=update_data
            )
            
            assert update_response.status_code == status.HTTP_200_OK
            updated_workflow = update_response.json()
            assert updated_workflow["name"] == "E2E Test Workflow Updated"
            
            # Step 7: Delete workflow
            delete_response = await client.delete(
                f"/api/v1/workflows/{workflow_id}",
                headers=headers
            )
            
            assert delete_response.status_code in [status.HTTP_200_OK, status.HTTP_204_NO_CONTENT]
            
            # Step 8: Verify deletion
            verify_response = await client.get(
                f"/api/v1/workflows/{workflow_id}",
                headers=headers
            )
            
            assert verify_response.status_code == status.HTTP_404_NOT_FOUND


class TestAuthenticationFlow:
    """Test authentication workflows"""
    
    @pytest.mark.asyncio
    async def test_login_after_signup(self):
        """Test login with newly created account"""
        async with AsyncClient(app=app, base_url="http://test", follow_redirects=True) as client:
            email = _unique_email("login_test")
            signup_data = {
                "email": email,
                "password": "TestPassword123!",
                "tenant_name": "Login Test Company",
                "plan": "starter"
            }
            
            await client.post("/api/v1/auth/signup", json=signup_data)
            
            # Login
            login_data = {
                "email": email,
                "password": "TestPassword123!"
            }
            
            login_response = await client.post(
                "/api/v1/auth/login",
                json=login_data
            )
            
            assert login_response.status_code == status.HTTP_200_OK
            login_json = login_response.json()
            assert "access_token" in login_json
            assert "tenant" in login_json and "id" in login_json["tenant"]

    @pytest.mark.asyncio
    async def test_plan_downgrade_is_validated_and_recorded(self):
        async with AsyncClient(app=app, base_url="http://test", follow_redirects=True) as client:
            signup = await client.post(
                "/api/v1/auth/signup",
                json={
                    "email": _unique_email("plan_change"),
                    "password": "SecurePassword123!@#",
                    "tenant_name": "Plan Change Test",
                    "plan": "professional",
                },
            )
            token = signup.json()["access_token"]
            headers = {"Authorization": f"Bearer {token}"}
            created = []
            for index in range(3):
                response = await client.post(
                    "/api/v1/workflows/",
                    json={
                        "name": f"Guarded flow {index}",
                        "description": "Plan validation test",
                        "definition": {
                            "nodes": [{"id": "start", "type": "trigger", "data": {"label": "Test message"}}],
                            "edges": [],
                            "variables": {},
                        },
                    },
                    headers=headers,
                )
                assert response.status_code == status.HTTP_201_CREATED
                created.append(response.json()["id"])

            blocked = await client.post("/api/v1/auth/plan", json={"plan": "starter"}, headers=headers)
            assert blocked.status_code == status.HTTP_409_CONFLICT
            assert "allows 2" in blocked.json()["detail"]

            await client.delete(f"/api/v1/workflows/{created[-1]}", headers=headers)
            changed = await client.post("/api/v1/auth/plan", json={"plan": "starter"}, headers=headers)
            assert changed.status_code == status.HTTP_200_OK
            event = changed.json()["plan_change"]
            assert event["monthly_delta_inr"] == 0
            assert event["notification"]["status"] == "not_configured"
    
    @pytest.mark.asyncio
    async def test_invalid_token_rejected(self):
        """Test that invalid tokens are rejected"""
        async with AsyncClient(app=app, base_url="http://test", follow_redirects=True) as client:
            headers = {"Authorization": "Bearer invalid_token_here"}
            
            response = await client.get(
                "/api/v1/workflows",
                headers=headers
            )
            
            assert response.status_code == status.HTTP_401_UNAUTHORIZED
    
    @pytest.mark.asyncio
    async def test_missing_token_rejected(self):
        """Test that requests without tokens are rejected"""
        async with AsyncClient(app=app, base_url="http://test", follow_redirects=True) as client:
            response = await client.get("/api/v1/workflows")
            
            assert response.status_code in [status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN]


class TestTenantIsolation:
    """Test tenant isolation in real scenarios"""
    
    @pytest.mark.asyncio
    async def test_tenant_cannot_access_other_tenant_data(self):
        """Test that tenants cannot access each other's data"""
        async with AsyncClient(app=app, base_url="http://test", follow_redirects=True) as client:
            # Create Tenant A
            tenant_a_data = {
                "email": _unique_email("tenant_a"),
                "password": "Password123!",
                "tenant_name": "Tenant A",
                "plan": "starter"
            }
            
            tenant_a_response = await client.post(
                "/api/v1/auth/signup",
                json=tenant_a_data
            )
            tenant_a_token = tenant_a_response.json()["access_token"]
            
            # Create Tenant B
            tenant_b_data = {
                "email": _unique_email("tenant_b"),
                "password": "Password123!",
                "tenant_name": "Tenant B",
                "plan": "professional"
            }
            
            tenant_b_response = await client.post(
                "/api/v1/auth/signup",
                json=tenant_b_data
            )
            tenant_b_token = tenant_b_response.json()["access_token"]
            
            # Tenant A creates a workflow
            workflow_data = {
                "name": "Tenant A Workflow",
                "description": "Private workflow",
                "definition": {
                    "nodes": [{"id": "start", "type": "trigger", "data": {"label": "Start"}}],
                    "edges": [],
                    "variables": {},
                }
            }
            
            create_response = await client.post(
                "/api/v1/workflows",
                headers={"Authorization": f"Bearer {tenant_a_token}"},
                json=workflow_data
            )
            
            workflow_id = create_response.json()["id"]
            
            # Tenant B tries to access Tenant A's workflow
            access_response = await client.get(
                f"/api/v1/workflows/{workflow_id}",
                headers={"Authorization": f"Bearer {tenant_b_token}"}
            )
            
            # Should be denied
            assert access_response.status_code in [
                status.HTTP_403_FORBIDDEN,
                status.HTTP_404_NOT_FOUND
            ]


class TestWebhookFlow:
    """Test webhook processing flow"""
    
    @pytest.mark.asyncio
    async def test_webhook_with_valid_signature(self):
        """Test webhook processing with valid HMAC signature"""
        async with AsyncClient(app=app, base_url="http://test", follow_redirects=True) as client:
            import hmac
            import hashlib
            import json
            from src.config.settings import settings
            
            payload = {
                "event": "message",
                "session": "test-session",
                "data": {
                    "id": "msg-123",
                    "sessionId": "test-session",
                    "from": "1234567890@c.us",
                    "to": "9876543210@c.us",
                    "body": "Hello bot",
                    "type": "chat",
                    "timestamp": 1700000000,
                }
            }
            
            payload_bytes = json.dumps(payload).encode()
            signature = hmac.new(
                settings.WEBHOOK_SECRET.encode(),
                payload_bytes,
                hashlib.sha256
            ).hexdigest()
            
            response = await client.post(
                "/webhook/",
                content=payload_bytes,
                headers={
                    "Content-Type": "application/json",
                    "X-Signature": signature,
                }
            )
            
            # Should accept webhook
            assert response.status_code in [
                status.HTTP_200_OK,
                status.HTTP_202_ACCEPTED
            ]
    
    @pytest.mark.asyncio
    async def test_webhook_with_invalid_signature(self):
        """Test webhook rejected with invalid signature"""
        async with AsyncClient(app=app, base_url="http://test", follow_redirects=True) as client:
            payload = {
                "event": "message",
                "session": "test-session",
                "data": {
                    "id": "msg-123",
                    "sessionId": "test-session",
                    "from": "1234567890@c.us",
                    "to": "9876543210@c.us",
                    "body": "Hello bot",
                    "type": "chat",
                    "timestamp": 1700000000,
                }
            }
            
            response = await client.post(
                "/webhook/",
                json=payload,
                headers={"X-Signature": "invalid_signature"}
            )
            
            # Should reject webhook
            assert response.status_code == status.HTTP_401_UNAUTHORIZED


class TestHealthAndMetrics:
    """Test health and metrics endpoints"""
    
    @pytest.mark.asyncio
    async def test_health_check(self):
        """Test health endpoint returns OK"""
        async with AsyncClient(app=app, base_url="http://test", follow_redirects=True) as client:
            response = await client.get("/health")
            
            assert response.status_code == status.HTTP_200_OK
            data = response.json()
            assert data["status"] == "healthy"
    
    @pytest.mark.asyncio
    async def test_metrics_endpoint(self):
        """Test metrics endpoint returns Prometheus format"""
        async with AsyncClient(app=app, base_url="http://test", follow_redirects=True) as client:
            response = await client.get("/metrics")
            
            assert response.status_code == status.HTTP_200_OK
            assert "text/plain" in response.headers.get("content-type", "")


class TestErrorHandling:
    """Test error handling and edge cases"""
    
    @pytest.mark.asyncio
    async def test_create_workflow_with_invalid_data(self):
        """Test error handling for invalid workflow data"""
        async with AsyncClient(app=app, base_url="http://test", follow_redirects=True) as client:
            # Create user first
            signup_data = {
                "email": _unique_email("error_test"),
                "password": "Password123!",
                "tenant_name": "Error Test",
                "plan": "starter"
            }
            
            signup_response = await client.post(
                "/api/v1/auth/signup",
                json=signup_data
            )
            token = signup_response.json()["access_token"]
            
            # Try to create workflow with invalid data
            invalid_workflow = {
                "name": "",  # Empty name
                "description": "Test",
                "definition": {}  # Invalid definition
            }
            
            response = await client.post(
                "/api/v1/workflows",
                headers={"Authorization": f"Bearer {token}"},
                json=invalid_workflow
            )
            
            # Should return validation error
            assert response.status_code in [
                status.HTTP_400_BAD_REQUEST,
                status.HTTP_422_UNPROCESSABLE_ENTITY
            ]
    
    @pytest.mark.asyncio
    async def test_rate_limiting(self):
        """Test rate limiting enforcement"""
        async with AsyncClient(app=app, base_url="http://test") as client:
            # This would test rate limiting
            # Make many requests and verify rate limit is enforced
            pass


class TestConcurrency:
    """Test concurrent operations"""
    
    @pytest.mark.asyncio
    async def test_concurrent_workflow_creation(self):
        """Test creating multiple workflows concurrently"""
        async with AsyncClient(app=app, base_url="http://test", follow_redirects=True) as client:
            # Create user
            signup_data = {
                "email": _unique_email("concurrent_test"),
                "password": "Password123!",
                "tenant_name": "Concurrent Test",
                "plan": "professional"
            }
            
            signup_response = await client.post(
                "/api/v1/auth/signup",
                json=signup_data
            )
            token = signup_response.json()["access_token"]
            headers = {"Authorization": f"Bearer {token}"}
            
            # Create multiple workflows concurrently
            async def create_workflow(index):
                workflow_data = {
                    "name": f"Concurrent Workflow {index}",
                    "description": f"Test workflow {index}",
                    "definition": {
                        "nodes": [{"id": "start", "type": "trigger", "data": {"label": "Start"}}],
                        "edges": [],
                        "variables": {},
                    }
                }
                return await client.post(
                    "/api/v1/workflows",
                    headers=headers,
                    json=workflow_data
                )
            
            # Create 5 workflows concurrently
            responses = await asyncio.gather(
                *[create_workflow(i) for i in range(5)]
            )
            
            # All should succeed
            assert all(r.status_code in [status.HTTP_200_OK, status.HTTP_201_CREATED] for r in responses)
            
            # Verify all workflows were created
            list_response = await client.get(
                "/api/v1/workflows",
                headers=headers
            )
            workflows = list_response.json()
            assert len(workflows) >= 5
