"""Paid plans that unlock a customer workspace.

Professional is stored as the existing `business` enum value.
None on a limit means that limit is uncapped.
"""

from src.database.models import TenantPlan

PLANS = {
    "starter": {
        "id": "starter",
        "label": "Starter",
        "enum": TenantPlan.STARTER,
        "max_workflows": 2,
        "max_messages_per_month": 5000,
    },
    "professional": {
        "id": "professional",
        "label": "Professional",
        "enum": TenantPlan.BUSINESS,
        "max_workflows": None,
        "max_messages_per_month": 50000,
    },
    "enterprise": {
        "id": "enterprise",
        "label": "Enterprise",
        "enum": TenantPlan.ENTERPRISE,
        "max_workflows": None,
        "max_messages_per_month": None,
    },
}

_LABELS = {
    "free": "Free",
    "starter": "Starter",
    "business": "Professional",
    "enterprise": "Enterprise",
}


def plan_value(plan) -> str:
    if plan is None:
        return "free"
    return plan.value if hasattr(plan, "value") else str(plan)


def plan_label(plan) -> str:
    value = plan_value(plan)
    return _LABELS.get(value, value.replace("_", " ").title())


def is_paid(plan) -> bool:
    return plan_value(plan) in {"starter", "business", "enterprise"}


def resolve_plan(name: str) -> dict:
    key = (name or "").strip().lower()
    if key == "business":
        key = "professional"
    spec = PLANS.get(key)
    if spec is None:
        raise ValueError(key)
    return spec


def apply_plan(tenant, name: str) -> dict:
    spec = resolve_plan(name)
    tenant.plan = spec["enum"]
    tenant.max_workflows = spec["max_workflows"]
    tenant.max_messages_per_month = spec["max_messages_per_month"]
    return spec


def public_plans() -> list[dict]:
    return [
        {
            "id": spec["id"],
            "label": spec["label"],
            "max_workflows": spec["max_workflows"],
            "max_messages_per_month": spec["max_messages_per_month"],
        }
        for spec in PLANS.values()
    ]
