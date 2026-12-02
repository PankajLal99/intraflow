"""Specialist agents a workspace can turn on or off."""

AGENTS = [
    {
        "id": "product_search",
        "name": "Product Search",
        "description": "Answers product questions and recommendations.",
    },
    {
        "id": "order_management",
        "name": "Order Management",
        "description": "Looks up orders, tracking, and cancellations.",
    },
    {
        "id": "customer_support",
        "name": "Customer Support",
        "description": "Handles questions, complaints, and handoff to a person.",
    },
]


def enabled_map(context: dict | None) -> dict[str, bool]:
    stored = {}
    if isinstance(context, dict) and isinstance(context.get("agents"), dict):
        stored = context["agents"]
    return {agent["id"]: bool(stored.get(agent["id"], True)) for agent in AGENTS}


def public_agents(context: dict | None) -> list[dict]:
    flags = enabled_map(context)
    return [{**agent, "enabled": flags[agent["id"]]} for agent in AGENTS]
