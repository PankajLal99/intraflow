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
