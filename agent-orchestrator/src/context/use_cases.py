"""Use-case packs copied onto a workspace at onboarding."""

from typing import Any, Dict, List, Optional


def _step(step_id: str, step_type: str, **data: str) -> Dict[str, Any]:
    return {
        "id": step_id,
        "type": step_type,
        "data": {
            "label": data.get("label", ""),
            "message": data.get("message", ""),
            "condition": data.get("condition", ""),
            "yes_condition": data.get("yes_condition", ""),
            "no_condition": data.get("no_condition", ""),
            "condition_mode": data.get("condition_mode", ""),
            "yes_label": data.get("yes_label", ""),
            "no_label": data.get("no_label", ""),
            "action": data.get("action", ""),
        },
    }


def _workflow(name: str, description: str, nodes: List[dict], edges: List[dict]) -> Dict[str, Any]:
    return {
        "name": name,
        "description": description,
        "definition": {"nodes": nodes, "edges": edges, "variables": {}},
    }


USE_CASES: List[Dict[str, Any]] = [
    {
        "id": "mobile_shop",
        "name": "Mobile shop",
        "summary": "Sell phones and accessories, and answer repair questions on WhatsApp.",
        "business_description": "A mobile phone shop. Help customers with phones, accessories, prices, stock, and repairs.",
        "tone": "shop assistant",
        "steer": "I can help with phones, accessories, prices, stock, and repairs.",
        "allowed_topics": ["phones", "accessories", "price", "stock", "repair", "warranty"],
        "blocked_topics": ["prescription", "diagnosis", "password reset", "nps score"],
        "workflows": [
            _workflow(
                "Product enquiry",
                "Ask which phone or accessory the customer wants and save the lead.",
                [
                    _step("start", "trigger", label="Customer asks about a phone"),
                    _step("ask", "message", label="Ask which product", message="Which phone or accessory are you looking for?"),
                    _step("save", "action", label="Save lead", action="save_lead"),
                ],
                [{"source": "start", "target": "ask"}, {"source": "ask", "target": "save"}],
            ),
            _workflow(
                "Repair status",
                "Take a repair request when the customer mentions a repair.",
                [
                    _step("start", "trigger", label="Customer message"),
                    _step("check", "condition", label="Mentions a repair", condition="message contains 'repair'"),
                    _step("yes", "message", label="Ask for the fault", message="Tell me the phone model and what is wrong, and I will check the repair."),
                    _step("no", "message", label="Ask them to say repair", message="Say repair and the phone model, and I will check it."),
                ],
                [
                    {"source": "start", "target": "check"},
                    {"source": "check", "target": "yes", "branch": "yes"},
                    {"source": "check", "target": "no", "branch": "no"},
                ],
            ),
            _workflow(
                "Lead capture",
                "Save a customer who wants a callback about a phone.",
                [
                    _step("start", "trigger", label="New shop message"),
                    _step("ask", "message", label="Ask for a callback", message="What phone do you want, and when should we call you?"),
                    _step("save", "action", label="Save lead", action="save_lead"),
                ],
                [{"source": "start", "target": "ask"}, {"source": "ask", "target": "save"}],
            ),
        ],
    },
    {
        "id": "software_support",
        "name": "Software support",
        "summary": "Collect product issues from existing customers and hand off when they ask for a person.",
        "business_description": "A software support desk for existing customers. Collect the product, the problem, and how severe it is. Do not sell hardware or give medical advice.",
        "tone": "support agent",
        "steer": "I can help with product issues, error messages, and reaching a person on the support team.",
        "allowed_topics": ["bug", "error", "login", "outage", "account", "handoff"],
        "blocked_topics": ["prescription", "diagnosis", "buy a phone", "appointment"],
        "workflows": [
            _workflow(
                "Ticket intake",
                "Ask which product failed and save the issue as a lead.",
                [
                    _step("start", "trigger", label="Customer reports a problem"),
                    _step("ask", "message", label="Ask for the issue", message="Which product is this about, and what went wrong?"),
                    _step("save", "action", label="Save ticket", action="save_lead"),
                ],
                [{"source": "start", "target": "ask"}, {"source": "ask", "target": "save"}],
            ),
            _workflow(
                "Known issue",
                "Reply with a known sign-in fix when the message mentions an error or a crash.",
                [
                    _step("start", "trigger", label="Customer message"),
                    _step("check", "condition", label="Mentions an error", condition="message contains 'error' or 'crash'"),
                    _step("yes", "message", label="Known fix", message="That sounds like a known sign-in error. Sign out, sign back in, and tell me if it is still broken."),
                    _step("no", "message", label="Ask for the error", message="Paste the error text, or say what you expected to happen."),
                ],
                [
                    {"source": "start", "target": "check"},
                    {"source": "check", "target": "yes", "branch": "yes"},
                    {"source": "check", "target": "no", "branch": "no"},
                ],
            ),
            _workflow(
                "Handoff to a person",
                "Pass the chat to a person when the customer asks for an agent.",
                [
                    _step("start", "trigger", label="Customer message"),
                    _step("check", "condition", label="Asks for a person", condition="message contains 'agent' or 'person'"),
                    _step("yes", "action", label="Hand off", action="handoff"),
                    _step("no", "message", label="Keep it on support", message="Describe the problem and I will log it. Say agent if you want a person."),
                ],
                [
                    {"source": "start", "target": "check"},
                    {"source": "check", "target": "yes", "branch": "yes"},
                    {"source": "check", "target": "no", "branch": "no"},
                ],
            ),
        ],
    },
    {
        "id": "doctor_appointments",
        "name": "Doctor appointments",
        "summary": "Book, reschedule, and cancel visits. Do not give a diagnosis.",
        "business_description": "A clinic receptionist on WhatsApp. Book, reschedule, and cancel appointments. Collect the name, reason, and preferred time. Do not diagnose or prescribe.",
        "tone": "clinic receptionist",
        "steer": "I can help you book, reschedule, or cancel an appointment. I cannot give medical advice.",
        "allowed_topics": ["appointment", "book", "reschedule", "cancel", "clinic", "visit"],
        "blocked_topics": ["buy a phone", "password reset", "order tracking", "prescription"],
        "workflows": [
            _workflow(
                "Book appointment",
                "Collect a name, reason, and preferred time, then save the request.",
                [
                    _step("start", "trigger", label="Patient wants a visit"),
                    _step("ask", "message", label="Collect booking details", message="Share your name, the reason for the visit, and a preferred day and time."),
                    _step("save", "action", label="Save request", action="save_lead"),
                ],
                [{"source": "start", "target": "ask"}, {"source": "ask", "target": "save"}],
            ),
            _workflow(
                "Reschedule",
                "Ask for a new time when the patient wants to move a visit.",
                [
                    _step("start", "trigger", label="Patient message"),
                    _step("check", "condition", label="Wants to reschedule", condition="message contains 'reschedule'"),
                    _step("yes", "message", label="Ask for the new time", message="What day and time should I move the appointment to?"),
                    _step("no", "message", label="Ask them to say reschedule", message="Say reschedule and the new time, and I will move the visit."),
                ],
                [
                    {"source": "start", "target": "check"},
                    {"source": "check", "target": "yes", "branch": "yes"},
                    {"source": "check", "target": "no", "branch": "no"},
                ],
            ),
            _workflow(
                "Cancellation",
                "Note a cancellation when the patient asks to cancel.",
                [
                    _step("start", "trigger", label="Patient message"),
                    _step("check", "condition", label="Wants to cancel", condition="message contains 'cancel'"),
                    _step("yes", "message", label="Confirm the request", message="I have noted the cancellation. The clinic will confirm it."),
                    _step("no", "message", label="Ask them to say cancel", message="Say cancel if you need to drop the appointment."),
                ],
                [
                    {"source": "start", "target": "check"},
                    {"source": "check", "target": "yes", "branch": "yes"},
                    {"source": "check", "target": "no", "branch": "no"},
                ],
            ),
        ],
    },
    {
        "id": "feedback",
        "name": "Feedback",
        "summary": "Collect a rating and a short comment, then stop. Do not sell or troubleshoot.",
        "business_description": "A feedback collector. Ask for a rating and a short comment, thank the customer, and stop. Do not sell, troubleshoot, or give advice.",
        "tone": "feedback collector",
        "steer": "I am only collecting feedback. A rating from 1 to 5 and a short comment is enough.",
        "allowed_topics": ["rating", "feedback", "review", "comment", "score"],
        "blocked_topics": ["prescription", "password reset", "repair my phone", "book an appointment"],
        "workflows": [
            _workflow(
                "Rating request",
                "Treat 1 to 3 as a low score and ask what to change. Treat other replies as a high score.",
                [
                    _step("start", "trigger", label="Customer sends a score"),
                    _step(
                        "check",
                        "condition",
                        label="Low score (1–3)?",
                        condition="The customer gives a rating from 1 to 3 out of 5",
                        yes_condition="The customer gives a rating from 1 to 3 out of 5",
                        no_condition="The customer gives a rating from 4 to 5 out of 5",
                        condition_mode="ai_prompt",
                        yes_label="Low score (1–3)",
                        no_label="High score or other",
                    ),
                    _step("yes", "message", label="Ask what to change", message="Sorry it missed the mark. What should we change?"),
                    _step("no", "message", label="Thank them", message="Thanks for the high score. Anything else we should know?"),
                ],
                [
                    {"source": "start", "target": "check"},
                    {"source": "check", "target": "yes", "branch": "yes"},
                    {"source": "check", "target": "no", "branch": "no"},
                ],
            ),
            _workflow(
                "Comment follow-up",
                "Ask for one sentence of feedback and save it.",
                [
                    _step("start", "trigger", label="Customer replies"),
                    _step("ask", "message", label="Ask for a comment", message="Tell us in one sentence what stood out."),
                    _step("save", "action", label="Save feedback", action="save_lead"),
                ],
                [{"source": "start", "target": "ask"}, {"source": "ask", "target": "save"}],
            ),
        ],
    },
]


def list_use_cases() -> List[Dict[str, Any]]:
    """Public catalog. Omits the workflow graphs."""
    cards = []
    for pack in USE_CASES:
        cards.append({
            "id": pack["id"],
            "name": pack["name"],
            "summary": pack["summary"],
            "tone": pack["tone"],
            "workflows": [
                {"name": item["name"], "description": item["description"]}
                for item in pack["workflows"]
            ],
        })
    return cards


def get_use_case(use_case_id: str) -> Optional[Dict[str, Any]]:
    for pack in USE_CASES:
        if pack["id"] == use_case_id:
            return pack
    return None


def context_from_pack(pack: Dict[str, Any]) -> Dict[str, Any]:
    return {
        "use_case": pack["id"],
        "use_case_name": pack["name"],
        "business_description": pack["business_description"],
        "tone": pack["tone"],
        "steer": pack["steer"],
        "allowed_topics": list(pack["allowed_topics"]),
        "blocked_topics": list(pack["blocked_topics"]),
    }
