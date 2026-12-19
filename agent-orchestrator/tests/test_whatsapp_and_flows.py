"""End-to-end tests for WhatsApp sessions, message simulation, agentic workflow nodes, and execution logs."""

from uuid import uuid4
import pytest
from fastapi import status
from httpx import AsyncClient

from src.main import app


@pytest.mark.asyncio
async def test_whatsapp_session_and_flow_execution_e2e():
    async with AsyncClient(app=app, base_url="http://test", follow_redirects=True) as client:
        email = f"wa_e2e_{uuid4().hex[:8]}@example.com"
        signup = await client.post(
            "/api/v1/auth/signup",
            json={
                "email": email,
                "password": "StrongPassword123!",
                "tenant_name": "WA Flow Co",
                "plan": "professional",
            },
        )
        assert signup.status_code in (status.HTTP_200_OK, status.HTTP_201_CREATED)
        token = signup.json()["access_token"]
        headers = {"Authorization": f"Bearer {token}"}

        # 1. Create a WhatsApp session (gracefully handles OpenWA offline)
        sess_resp = await client.post(
            "/api/v1/whatsapp/sessions",
            headers=headers,
            json={"session_id": f"wa-test-{uuid4().hex[:6]}", "phone_number": "+15550101234"},
        )
        assert sess_resp.status_code == status.HTTP_201_CREATED
        sess_data = sess_resp.json()
        session_id = sess_data["session_id"]

        # List sessions
        list_resp = await client.get("/api/v1/whatsapp/sessions", headers=headers)
        assert list_resp.status_code == status.HTTP_200_OK
        assert any(s["session_id"] == session_id for s in list_resp.json())

        # 2. Create and activate a branching workflow
        wf_resp = await client.post(
            "/api/v1/workflows/",
            headers=headers,
            json={
                "name": "Order & Agent Flow",
                "description": "Checks order status or uses AI agent",
                "definition": {
                    "nodes": [
                        {"id": "n1", "type": "trigger", "data": {"label": "Incoming WhatsApp"}},
                        {"id": "n2", "type": "condition", "data": {"label": "Order?", "condition": "order"}},
                        {"id": "n3", "type": "action", "data": {"label": "Lookup Order", "action": "lookup_order"}},
                        {"id": "n4", "type": "agent", "data": {"label": "AI Reply", "message": "Help customer"}},
                    ],
                    "edges": [
                        {"source": "n1", "target": "n2"},
                        {"source": "n2", "target": "n3"},
                        {"source": "n2", "target": "n4"},
                    ],
                    "variables": {},
                },
            },
        )
        assert wf_resp.status_code == status.HTTP_201_CREATED
        wf_id = wf_resp.json()["id"]

        activate_resp = await client.put(
            f"/api/v1/workflows/{wf_id}",
            headers=headers,
            json={"status": "active"},
        )
        assert activate_resp.status_code == status.HTTP_200_OK
        assert activate_resp.json()["status"] == "active"

        # 3. Simulate an inbound WhatsApp message matching the order branch
        sim_resp = await client.post(
            "/api/v1/whatsapp/simulate",
            headers=headers,
            json={
                "session_id": session_id,
                "from_number": "15550109999@c.us",
                "message": "Where is my order ORD-1002?",
            },
        )
        assert sim_resp.status_code == status.HTTP_200_OK
        sim = sim_resp.json()
        assert sim["blocked"] is False
        assert "ORD-1002" in sim["reply"]
        assert sim["workflow_id"] == wf_id
        assert sim["execution_id"] is not None
        assert sim["conversation_id"] is not None
        assert len(sim["trace"]) == 3

        # 4. Verify execution shows up in /api/v1/workflows/executions
        exec_resp = await client.get("/api/v1/workflows/executions", headers=headers)
        assert exec_resp.status_code == status.HTTP_200_OK
        executions = exec_resp.json()
        assert any(ex["id"] == sim["execution_id"] and ex["workflow_name"] == "Order & Agent Flow" for ex in executions)

        # 5. Verify conversation was persisted in /api/v1/conversations/
        conv_resp = await client.get("/api/v1/conversations/", headers=headers)
        assert conv_resp.status_code == status.HTTP_200_OK
        convs = conv_resp.json()
        assert any(c["id"] == sim["conversation_id"] for c in convs)

        # 6. Delete session
        del_resp = await client.delete(f"/api/v1/whatsapp/sessions/{session_id}", headers=headers)
        assert del_resp.status_code == status.HTTP_204_NO_CONTENT


@pytest.mark.asyncio
async def test_multi_flow_classification_routing():
    """When multiple workflows are ACTIVE, select_workflow_for_message routes to the best match."""
    from src.workflow.runner import select_workflow_for_message

    workflows = [
        {
            "id": "wf-lead",
            "name": "Lead Qualification",
            "description": "Collect pricing quote and schedule a sales call",
            "definition": {"nodes": [{"id": "1", "type": "trigger", "data": {"label": "Sales inquiry"}}]},
        },
        {
            "id": "wf-order",
            "name": "Order Tracking",
            "description": "Look up order delivery status",
            "definition": {"nodes": [{"id": "1", "type": "action", "data": {"label": "Lookup order", "action": "lookup_order"}}]},
        },
    ]

    picked_order = await select_workflow_for_message(workflows, "Where is my order ORD-1002?")
    assert picked_order["id"] == "wf-order"

    picked_lead = await select_workflow_for_message(workflows, "Can we schedule a call for pricing?")
    assert picked_lead["id"] == "wf-lead"


@pytest.mark.asyncio
async def test_condition_modes_keywords_regex_and_ai_prompt():
    """Condition nodes support comma-separated keywords, regex, and AI prompt modes."""
    from src.workflow.runner import run_workflow_async

    # Keywords mode
    kw_flow = {
        "nodes": [
            {"id": "1", "type": "trigger", "data": {"label": "Start"}},
            {"id": "2", "type": "condition", "data": {"label": "Brand", "condition_mode": "keywords", "condition": "apple, macbook, iphone"}},
            {"id": "3", "type": "message", "data": {"message": "Yes Apple"}},
            {"id": "4", "type": "message", "data": {"message": "Other Brand"}},
        ],
        "edges": [
            {"source": "1", "target": "2"},
            {"source": "2", "target": "3"},
            {"source": "2", "target": "4"},
        ],
    }
    res_kw = await run_workflow_async(kw_flow, "Do you have MacBook Pro?")
    assert res_kw["reply"] == "Yes Apple"
    assert res_kw["trace"][1]["method"] == "keywords"

    # Regex mode
    rx_flow = {
        "nodes": [
            {"id": "1", "type": "trigger", "data": {"label": "Start"}},
            {"id": "2", "type": "condition", "data": {"label": "Order ID", "condition_mode": "regex", "condition": r"\bORD-\d{4}\b"}},
            {"id": "3", "type": "message", "data": {"message": "Valid Order ID"}},
            {"id": "4", "type": "message", "data": {"message": "No Order ID"}},
        ],
        "edges": [
            {"source": "1", "target": "2"},
            {"source": "2", "target": "3"},
            {"source": "2", "target": "4"},
        ],
    }
    res_rx = await run_workflow_async(rx_flow, "Track ORD-1002 please")
    assert res_rx["reply"] == "Valid Order ID"
    assert res_rx["trace"][1]["method"] == "regex"

    # AI prompt fallback mode
    ai_flow = {
        "nodes": [
            {"id": "1", "type": "trigger", "data": {"label": "Start"}},
            {"id": "2", "type": "condition", "data": {"label": "Pricing", "condition_mode": "ai_prompt", "condition": "Customer asks about pricing or discount"}},
            {"id": "3", "type": "message", "data": {"message": "Pricing Info"}},
            {"id": "4", "type": "message", "data": {"message": "General Info"}},
        ],
        "edges": [
            {"source": "1", "target": "2"},
            {"source": "2", "target": "3"},
            {"source": "2", "target": "4"},
        ],
    }
    res_ai = await run_workflow_async(ai_flow, "What is the discount?")
    assert res_ai["reply"] == "Pricing Info"


@pytest.mark.asyncio
async def test_tenant_scoped_apis_and_api_step_runner():
    """External APIs are isolated per customer workspace and usable as an 'api' workflow step."""
    from src.workflow.runner import run_workflow_async

    async with AsyncClient(app=app, base_url="http://test", follow_redirects=True) as client:
        s1 = await client.post("/api/v1/auth/signup", json={
            "email": f"api_a_{uuid4().hex[:6]}@example.com",
            "password": "Password123!",
            "tenant_name": "API Tenant A",
            "plan": "professional",
        })
        s2 = await client.post("/api/v1/auth/signup", json={
            "email": f"api_b_{uuid4().hex[:6]}@example.com",
            "password": "Password123!",
            "tenant_name": "API Tenant B",
            "plan": "professional",
        })
        h1 = {"Authorization": f"Bearer {s1.json()['access_token']}"}
        h2 = {"Authorization": f"Bearer {s2.json()['access_token']}"}

        created = await client.post("/api/v1/apis/", headers=h1, json={
            "name": "Store Inventory",
            "url": "http://127.0.0.1:8000/api/v1/whatsapp/catalog/products",
            "method": "GET",
        })
        assert created.status_code == status.HTTP_201_CREATED
        api_id = created.json()["id"]

        list_a = (await client.get("/api/v1/apis/", headers=h1)).json()
        list_b = (await client.get("/api/v1/apis/", headers=h2)).json()
        assert any(a["id"] == api_id for a in list_a)
        assert not any(a["id"] == api_id for a in list_b)

    # Test api step -> agent step composition
    flow = {
        "nodes": [
            {"id": "1", "type": "trigger", "data": {"label": "Start"}},
            {"id": "2", "type": "api", "data": {"label": "Store Inventory", "api_id": "inv-1", "api_url": "http://127.0.0.1:8000/api/v1/whatsapp/catalog/products"}},
            {"id": "3", "type": "agent", "data": {"label": "Summarizer", "agent_type": "api_summarizer"}},
        ],
        "edges": [{"source": "1", "target": "2"}, {"source": "2", "target": "3"}],
    }
    res = await run_workflow_async(flow, "Apple")
    assert res["trace"][1]["type"] == "api"
    assert res["trace"][2]["type"] == "agent"
    assert res["trace"][2]["agent_type"] == "api_summarizer"


@pytest.mark.asyncio
async def test_openwa_attendance_dispatch_to_group_and_phones(monkeypatch):
    """Attendance check-in/out enqueues one-way OpenWA jobs and worker delivers to group JID + phones."""
    from types import SimpleNamespace
    from src.api.ai_command_routes import AttendanceEventRequest, _dispatch_attendance_to_groups
    from src.services import queue_service
    from src.services.openwa_client import OpenWAClient

    queued_jobs = []
    sent_calls = []

    async def fake_queue_outbound(job):
        queued_jobs.append(job)
        return True

    async def fake_join(self, session_id, invite_link_or_code):
        assert session_id == "manish-traders-wa"
        assert "Homy5spCC5hBFVa5SjE4X3" in invite_link_or_code
        return "120363000000000001@g.us"

    async def fake_send_text(self, session_id, to, text):
        sent_calls.append((session_id, to, text))
        return {"ok": True, "to": to}

    monkeypatch.setattr(queue_service, "queue_openwa_outbound", fake_queue_outbound)
    monkeypatch.setattr(OpenWAClient, "join_group_by_link", fake_join)
    monkeypatch.setattr(OpenWAClient, "send_text_message", fake_send_text)

    tenant = SimpleNamespace(
        name="Manish Traders",
        context={
            "whatsapp_provider": "openwa",
            "openwa_session_id": "manish-traders-wa",
            "attendance_notify_phones": ["9009747829", "+91 83054 86161"],
            "group_automations": [
                {
                    "id": "manish-att-grp1",
                    "group_id": "local-group-manish-att-grp1",
                    "group_name": "Manish Traders Attendance",
                    "invite_link": "https://chat.whatsapp.com/Homy5spCC5hBFVa5SjE4X3?mode=gi_t",
                    "phones": ["919009747829", "918305486161"],
                    "events": ["attendance_checkin", "attendance_checkout"],
                    "enabled": True,
                }
            ],
        },
    )

    res = await _dispatch_attendance_to_groups(
        tenant,
        AttendanceEventRequest(employee_name="Ramesh", event_type="check_in", store_name="Main Store"),
    )
    assert res["event"] == "check_in"
    assert "Attendance Check-In" in res["message"]
    assert len(queued_jobs) == 3

    for job in queued_jobs:
        ok = await queue_service.process_openwa_outbound_job(job)
        assert ok is True

    targets = [call[1] for call in sent_calls]
    assert "120363000000000001@g.us" in targets
    assert "919009747829" in targets
    assert "918305486161" in targets
    assert all(call[0] == "manish-traders-wa" for call in sent_calls)
