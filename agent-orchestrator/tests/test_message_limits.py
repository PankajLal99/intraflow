from uuid import uuid4

import pytest
from fastapi import HTTPException

from src.billing.usage_limits import (
    message_limits_for_tenant,
    monthly_live_outbound_count,
    require_monthly_message_capacity,
)
from src.database.models import Tenant, TenantPlan


def test_default_launch_limits_are_fifty_plus_one_hundred():
    tenant = Tenant(plan=TenantPlan.STARTER, context={})
    assert message_limits_for_tenant(tenant) == {
        "included_messages_per_month": 50,
        "additional_messages_per_month": 100,
        "max_messages_per_month": 150,
    }


def test_customer_override_preserves_custom_limit():
    tenant = Tenant(
        plan=TenantPlan.BUSINESS,
        context={
            "message_limits": {
                "included_messages_per_month": 500,
                "additional_messages_per_month": 1000,
            }
        },
    )
    assert message_limits_for_tenant(tenant)["max_messages_per_month"] == 1500


def test_existing_custom_plan_keeps_contract_limit_and_rates():
    from src.api.analytics_routes import get_pricing_model

    tenant = Tenant(
        plan=TenantPlan.BUSINESS,
        max_messages_per_month=50000,
        context={
            "billing_mode": "custom",
            "custom_plan_label": "Manish Traders Custom",
            "custom_first_message_rate_inr": 0.40,
            "custom_repeat_message_rate_inr": 0.25,
            "custom_ai_run_rate_inr": 0.30,
        },
    )
    limits = message_limits_for_tenant(tenant)
    pricing = get_pricing_model(tenant)
    assert limits["max_messages_per_month"] == 50000
    assert pricing["is_custom"] is True
    assert pricing["openwa_per_msg_inr"] == 0.40
    assert pricing["openwa_repeat_msg_inr"] == 0.25
    assert pricing["ai_run_inr"] == 0.30


@pytest.mark.asyncio
async def test_test_messages_are_excluded_from_live_usage():
    class Result:
        def all(self):
            return [
                ("outbound", "live-session", {}),
                ("inbound", "live-session", {}),
                ("outbound", "simulator", {}),
                ("outbound", "workflow-test", {}),
                ("outbound", "custom-test", {"test_mode": True}),
            ]

    class Session:
        async def execute(self, _query):
            return Result()

    assert await monthly_live_outbound_count(Session(), uuid4()) == 1


@pytest.mark.asyncio
async def test_capacity_blocks_after_custom_hard_limit(monkeypatch):
    tenant = Tenant(
        plan=TenantPlan.BUSINESS,
        context={
            "message_limits": {
                "included_messages_per_month": 5,
                "additional_messages_per_month": 5,
            }
        },
    )

    class Session:
        async def get(self, _model, _tenant_id):
            return tenant

    async def counted_live_messages(_db, _tenant_id):
        return 10

    monkeypatch.setattr(
        "src.billing.usage_limits.monthly_live_outbound_count",
        counted_live_messages,
    )
    with pytest.raises(HTTPException) as exc:
        await require_monthly_message_capacity(Session(), uuid4())
    assert exc.value.status_code == 429
