"""Use-case packs and the parent-agent context check."""

from src.agents.parent_agent import off_context
from src.context.use_cases import USE_CASES, context_from_pack, get_use_case
from src.workflow.runner import run_workflow


def test_catalog_covers_the_four_businesses():
    assert [pack["id"] for pack in USE_CASES] == [
        "mobile_shop",
        "software_support",
        "doctor_appointments",
        "feedback",
    ]


def test_mobile_shop_blocks_a_clinic_request():
    result = off_context("Can you write a prescription?", context_from_pack(get_use_case("mobile_shop")))
    assert result is not None
    assert result.allow is False
    assert result.reason == "off_context"
    assert "phones" in result.message


def test_feedback_allows_a_rating():
    assert off_context("I would give it a 5", context_from_pack(get_use_case("feedback"))) is None


def test_sample_workflows_run():
    shop = get_use_case("mobile_shop")["workflows"][1]["definition"]
    repair = run_workflow(shop, "My screen needs a repair")
    assert "phone model" in repair["reply"]

    clinic = get_use_case("doctor_appointments")["workflows"][0]["definition"]
    booking = run_workflow(clinic, "I need a visit tomorrow")
    assert "preferred day" in booking["reply"]

    feedback = get_use_case("feedback")["workflows"][0]["definition"]
    low = run_workflow(feedback, "I give it a 2")
    assert "missed the mark" in low["reply"]
    low_in_words = run_workflow(feedback, "I would give it a two")
    assert "missed the mark" in low_in_words["reply"]
    high = run_workflow(feedback, "I give it a 5")
    assert "high score" in high["reply"]
    unmatched = run_workflow(feedback, "I like it")
    assert unmatched["reply"] == ""
    assert unmatched["trace"][-1]["output"] == "unmatched"

    reordered = {
        **feedback,
        "edges": [feedback["edges"][2], feedback["edges"][0], feedback["edges"][1]],
    }
    high_after_reorder = run_workflow(reordered, "I give it a 5")
    assert "high score" in high_after_reorder["reply"]


def test_plain_english_negated_no_rule():
    definition = {
        "nodes": [
            {"id": "start", "type": "trigger", "data": {"label": "Support request"}},
            {
                "id": "check",
                "type": "condition",
                "data": {
                    "label": "Order request?",
                    "condition_mode": "ai_prompt",
                    "yes_condition": "The customer is asking about an order or delivery",
                    "no_condition": "The customer is not asking about an order or delivery",
                },
            },
            {"id": "yes", "type": "message", "data": {"label": "Order route", "message": "order"}},
            {"id": "no", "type": "message", "data": {"label": "Other route", "message": "other"}},
        ],
        "edges": [
            {"source": "start", "target": "check"},
            {"source": "check", "target": "yes", "branch": "yes"},
            {"source": "check", "target": "no", "branch": "no"},
        ],
    }
    order = run_workflow(definition, "Where is my order?")
    assert order["trace"][-2]["output"] == "yes"
    refund = run_workflow(definition, "I need a refund")
    assert refund["trace"][-2]["output"] == "no"
