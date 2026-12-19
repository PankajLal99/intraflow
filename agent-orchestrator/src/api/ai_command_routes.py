"""ChatGPT-style AI Command Bar & WhatsApp Group / Attendance Automation routes."""

from __future__ import annotations

import asyncio
import json
import logging
import re
import uuid
from datetime import datetime
from typing import Any, Awaitable, Callable, Dict, List, Optional
from uuid import UUID

from fastapi import APIRouter, Depends, Header, HTTPException, status
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.auth.jwt import get_current_user
from src.agents.intraflow_langgraph import build_intraflow_graph, load_system_rules
from src.agents.scope_guard import evaluate_system_scope, sanitize_agent_output
from src.config.settings import settings
from src.database import get_db
from src.database.models import AICommandMessage, AICommandSession, FeatureRequest, Tenant, Workflow, WorkflowStatus
from src.services.meta_openapi_service import search_meta_openapi
from src.services.meta_whatsapp_client import MetaWhatsAppClient

logger = logging.getLogger(__name__)
router = APIRouter()


class AICommandRequest(BaseModel):
    prompt: str = Field(..., min_length=1, max_length=4000)
    history: List[Dict[str, str]] = Field(default_factory=list)
    execute: bool = Field(default=True)
    session_id: Optional[str] = None


class AttendanceEventRequest(BaseModel):
    employee_name: str = Field(..., min_length=1, max_length=200)
    event_type: str = Field(default="check_in")  # check_in | check_out
    timestamp: Optional[str] = None
    store_name: str = Field(default="")
    group_id: Optional[str] = None


def _extract_phones(text: str) -> List[str]:
    raw = re.findall(r"(?:\+?\d[\d\s\-]{8,14}\d)", text or "")
    cleaned: List[str] = []
    seen = set()
    for item in raw:
        digits = re.sub(r"\D", "", item)
        if len(digits) == 10:
            digits = f"91{digits}"
        if 10 <= len(digits) <= 15 and digits not in seen:
            seen.add(digits)
            cleaned.append(digits)
    return cleaned


def _parse_command_deterministic(prompt: str) -> Dict[str, Any]:
    low = prompt.lower()
    wants_group = bool(re.search(r"\b(create|make|new|setup)\b.*\bgroup\b", low))
    wants_attendance = bool(re.search(r"\b(attend[ae]nce|check[\s\-]?in|check[\s\-]?out)\b", low))
    wants_list_groups = bool(re.search(r"\b(list|show|get)\b.*\b(groups?|automations?)\b", low))
    wants_test_attendance = bool(
        re.search(r"\b(send|trigger|test|log)\b.*\b(check[\s\-]?in|check[\s\-]?out|attend[ae]nce)\b", low)
        and not wants_group
    )
    phones = _extract_phones(prompt)

    group_name = ""
    for pat in (
        r"(?:called|named|name(?:\s+it|\s+as)?|call\s+it(?:\s+as)?|group\s+name)\s+['\"]?([A-Za-z0-9 _\-]{2,60})['\"]?(?=\s+(?:and|with|for|to|always)\b|[,.!?]|$)",
        r"group\s+['\"]([^'\"]{2,60})['\"]",
    ):
        m = re.search(pat, prompt, flags=re.I)
        if m:
            group_name = m.group(1).strip(" .,'\"")
            break

    if wants_group:
        return {
            "intent": "create_group_and_automate",
            "group_name": group_name or "Staff Attendance",
            "phones": phones,
            "attendance_automation": wants_attendance,
        }
    if wants_test_attendance:
        ev = "check_out" if re.search(r"\bcheck[\s\-]?out\b", low) else "check_in"
        emp_m = re.search(r"\bfor\s+([A-Za-z][A-Za-z .]{1,40}?)(?=\s+(?:at|in|on|to)\b|[,.!?]|$)", prompt, flags=re.I)
        return {
            "intent": "send_attendance_event",
            "employee_name": emp_m.group(1).strip() if emp_m else "Staff Member",
            "event_type": ev,
        }
    if wants_list_groups:
        return {"intent": "list_groups"}
    scope_dec = evaluate_system_scope(prompt, mode="workspace")
    if not scope_dec.allow:
        return {"intent": "out_of_scope", "reason": scope_dec.reason, "reply": scope_dec.reply}
    if re.search(r"\b(create|build|make|setup|design|add|generate)\b.*\bworkflow\b", low):
        return {"intent": "create_workflow", "prompt": prompt}
    if re.search(
        r"\b(whatsapp|template|templates|flow|flows|qr\s*code|business\s*profile|quality\s*rating|phone\s*number|media|broadcast|interactive|webhook|analytics|waba)\b",
        low,
    ) and not re.search(r"\b(shopify|tally|gst|zoho|erp|razorpay)\b", low):
        return {"intent": "whatsapp_operation", "operation_query": prompt}
    if re.search(r"\b(shopify|tally|gst|zoho|voice\s*call|auto[\s\-]?call|daily\s+summary|every\s+day\s+at|erp|razorpay\s+payout)\b", low):
        return {
            "intent": "feature_request",
            "feasible": True,
            "proposed_solution": (
                f"Add a scheduled/webhook connector for '{prompt.strip()[:120]}' using a new FastAPI route + background job "
                "and expose it as a workflow action node."
            ),
        }
    return {"intent": "query", "query": prompt}


async def _parse_command_with_ai(prompt: str) -> Dict[str, Any]:
    parsed = _parse_command_deterministic(prompt)
    if parsed["intent"] != "query":
        return parsed

    api_key = settings.OPENROUTER_API_KEY or settings.OPENAI_API_KEY
    if not api_key:
        return parsed

    import httpx

    base_url = settings.OPENROUTER_BASE_URL if settings.OPENROUTER_API_KEY else "https://api.openai.com/v1"
    try:
        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.post(
                f"{base_url.rstrip('/')}/chat/completions",
                headers={"Authorization": f"Bearer {api_key}"},
                json={
                    "model": settings.LLM_MODEL or "openai/gpt-4o-mini",
                    "temperature": 0,
                    "max_tokens": 220,
                    "response_format": {"type": "json_object"},
                    "messages": [
                        {
                            "role": "system",
                            "content": (
                                "Extract structured intent from a business owner's ChatGPT-style command. "
                                "Supported capabilities in IntraFlow today: creating WhatsApp groups + sending invite links, "
                                "sending attendance check-in/check-out notifications to groups, listing groups, searching inventory products, "
                                "and ANY Meta WhatsApp Cloud API operation (templates, flows, QR codes, business profile, phone numbers, interactive messages, media, analytics). "
                                "If the user asks for an external integration or feature NOT supported by IntraFlow or Meta WhatsApp Cloud API (e.g., Shopify sync, Tally/GST daily report, voice calling, custom ERP sync), "
                                "set intent='feature_request', feasible=true/false, and write a concise 2-3 sentence technical 'proposed_solution'. "
                                "If the user asks for something completely unrelated to IntraFlow or business/WhatsApp operations (e.g., writing generic Python/HTML code, hello world, poems, jokes, general homework), set intent='out_of_scope'. "
                                "Otherwise return JSON with key 'intent' in {'create_workflow', 'create_group_and_automate', 'send_attendance_event', 'list_groups', 'whatsapp_operation', 'search_products', 'general', 'out_of_scope'}. "
                                "For whatsapp_operation include: operation_query (str, concise keywords for Meta OpenAPI search). "
                                "For create_group_and_automate include: group_name (str), phones (list[str]), attendance_automation (bool). "
                                "For send_attendance_event include: employee_name (str), event_type ('check_in'|'check_out'). "
                                "For search_products include: query (str)."
                            ),
                        },
                        {"role": "user", "content": prompt},
                    ],
                },
            )
        if resp.status_code < 400:
            data = json.loads(resp.json()["choices"][0]["message"]["content"])
            if isinstance(data, dict) and data.get("intent"):
                return data
    except Exception as exc:
        logger.warning("AI command parse fallback: %s", exc)
    return parsed


async def _dispatch_attendance_to_groups(
    tenant: Tenant,
    payload: AttendanceEventRequest,
) -> Dict[str, Any]:
    import asyncio
    from src.services.openwa_client import OpenWAClient

    ctx = dict(tenant.context or {})
    automations = list(ctx.get("group_automations") or [])
    targets = [
        a for a in automations
        if a.get("enabled", True)
        and (
            a.get("event") in {"attendance_checkin_checkout", "attendance", "all"}
            or any("attendance" in str(ev).lower() for ev in (a.get("events") or []))
        )
        and (not payload.group_id or str(a.get("group_id")) == str(payload.group_id))
    ]
    if payload.group_id and not targets:
        targets = [{"group_id": payload.group_id, "group_name": "Selected Group"}]

    ev_norm = "check_out" if "out" in (payload.event_type or "").lower() else "check_in"
    ts = payload.timestamp or datetime.now().strftime("%d %b %Y, %I:%M %p")
    store = payload.store_name or str(ctx.get("shop_name") or tenant.name or "Main Store")
    icon = "🚪" if ev_norm == "check_out" else "✅"
    label = "Attendance Check-Out" if ev_norm == "check_out" else "Attendance Check-In"
    msg = f"{icon} *{label}*\n• Staff: {payload.employee_name}\n• Time: {ts}\n• Store: {store}"

    openwa_session_id = str(ctx.get("openwa_session_id") or "").strip()
    prefer_openwa = str(ctx.get("whatsapp_provider") or "").lower() == "openwa" or bool(openwa_session_id)

    def _norm_phones(raw_list: List[Any]) -> List[str]:
        out: List[str] = []
        for p in raw_list:
            digits = re.sub(r"\D", "", str(p or ""))
            if len(digits) == 10 and digits[0] in "6789":
                digits = f"91{digits}"
            if 10 <= len(digits) <= 15 and digits not in out:
                out.append(digits)
        return out

    notify_phones: List[str] = _norm_phones(list(ctx.get("attendance_notify_phones") or []))
    for target in targets:
        for ph in _norm_phones(list(target.get("phones") or [])):
            if ph not in notify_phones:
                notify_phones.append(ph)

    results = []
    if prefer_openwa and openwa_session_id:
        openwa = OpenWAClient()
        for idx, target in enumerate(targets):
            gid = str(target.get("group_id") or "").strip()
            invite_link = str(target.get("invite_link") or "").strip()
            if gid.startswith("local-group-") and invite_link and "chat.whatsapp.com" in invite_link:
                resolved_gid = await openwa.join_group_by_link(openwa_session_id, invite_link)
                if resolved_gid:
                    gid = resolved_gid
                    target["group_id"] = resolved_gid
            if gid and not gid.startswith("local-group-"):
                try:
                    if idx > 0:
                        await asyncio.sleep(1.5)
                    resp = await openwa.send_text_message(session_id=openwa_session_id, to=gid, text=msg)
                    results.append({"provider": "openwa", "group_id": gid, "group_name": target.get("group_name"), "sent": True, "openwa": resp})
                except Exception as exc:
                    results.append({"provider": "openwa", "group_id": gid, "group_name": target.get("group_name"), "sent": False, "error": str(exc)})
            else:
                results.append({"provider": "openwa", "group_id": gid or "unlinked", "group_name": target.get("group_name"), "sent": False, "reason": "pending_openwa_group_jid"})

        for ph in notify_phones:
            try:
                await asyncio.sleep(1.5)
                resp = await openwa.send_text_message(session_id=openwa_session_id, to=ph, text=msg)
                results.append({"provider": "openwa", "phone": ph, "sent": True, "openwa": resp})
            except Exception as exc:
                results.append({"provider": "openwa", "phone": ph, "sent": False, "error": str(exc)})
    else:
        pnid = str(ctx.get("meta_phone_number_id") or "").strip() or None
        client = MetaWhatsAppClient.from_business(ctx)
        for target in targets:
            gid = str(target.get("group_id") or "").strip()
            if not gid:
                continue
            if gid.startswith("local-group-"):
                results.append({"group_id": gid, "group_name": target.get("group_name"), "sent": False, "reason": "pending_meta_group_id"})
                continue
            try:
                resp = await client.send_group_message(group_id=gid, text=msg, phone_number_id=pnid)
                results.append({"group_id": gid, "group_name": target.get("group_name"), "sent": True, "meta": resp})
            except Exception as exc:
                results.append({"group_id": gid, "group_name": target.get("group_name"), "sent": False, "error": str(exc)})

    return {"event": ev_norm, "message": msg, "targets": len(targets), "phones": notify_phones, "dispatched": results}


def _analyze_command_conflicts(
    prompt: str,
    parsed: Dict[str, Any],
    workflows: List[Workflow],
    ctx: Dict[str, Any],
    planned_op: Optional[Dict[str, Any]] = None,
) -> List[Dict[str, str]]:
    """Inspect existing workflows, group automations, and Meta credentials for clashes or problems."""
    conflicts: List[Dict[str, str]] = []
    low = (prompt or "").lower()
    intent = str(parsed.get("intent") or "")
    prompt_terms = {
        tok
        for tok in re.findall(r"[a-z0-9_]{3,}", low)
        if tok not in {
            "the", "and", "for", "with", "this", "that", "all", "whatsapp", "from", "into",
            "always", "send", "create", "make", "show", "list", "what", "can", "how", "why",
            "when", "where", "who", "does", "are", "you", "have", "has", "had", "will",
            "would", "should", "could", "about", "please", "tell", "want", "need", "like", "use",
        }
    }

    is_read_only_op = intent == "whatsapp_operation" and str((planned_op or {}).get("method") or "GET").upper() == "GET"

    # 1. Check existing workflows for trigger/domain clashes
    for wf in workflows:
        wf_status = getattr(wf.status, "value", str(wf.status or "")).lower()
        defn_str = json.dumps(wf.definition or {}, default=str).lower()
        wf_hay = f"{wf.name or ''} {wf.description or ''} {defn_str}".lower()
        overlap = sorted(t for t in prompt_terms if t in wf_hay)
        is_attendance_clash = (
            intent in {"create_group_and_automate", "send_attendance_event"}
            and any(k in wf_hay for k in ("attendance", "check_in", "check_out"))
        )
        is_whatsapp_clash = (
            intent == "whatsapp_operation"
            and not is_read_only_op
            and len(overlap) >= 2
            and wf_status == "active"
        )
        is_workflow_clash = (
            intent == "create_workflow"
            and wf_status == "active"
            and len(overlap) >= 2
        )
        if is_attendance_clash or is_whatsapp_clash or is_workflow_clash:
            conflicts.append({
                "severity": "warning",
                "source": "workflow",
                "title": f"Overlaps with {wf_status} workflow '{wf.name}' (v{wf.version})",
                "detail": (
                    f"Existing workflow '{wf.name}' already handles related terms: {', '.join(overlap[:5]) or 'attendance/routing'}. "
                    "Verify trigger priority so both flows don't fire duplicate messages."
                ),
            })

    # 2. Check existing group automations for duplicates or attendance fan-out
    automations = list(ctx.get("group_automations") or [])
    if intent == "create_group_and_automate":
        target_name = str(parsed.get("group_name") or "").strip().lower()
        for auto in automations:
            existing_name = str(auto.get("group_name") or "").strip().lower()
            if target_name and existing_name == target_name:
                conflicts.append({
                    "severity": "warning",
                    "source": "group_automation",
                    "title": f"Duplicate group name '{auto.get('group_name')}'",
                    "detail": f"An automation rule already exists for '{auto.get('group_name')}' ({auto.get('group_id')}). Creating another may split messages across two groups.",
                })
            elif parsed.get("attendance_automation", True) and auto.get("event") in {"attendance_checkin_checkout", "attendance", "all"}:
                conflicts.append({
                    "severity": "warning",
                    "source": "group_automation",
                    "title": f"Multiple attendance groups ('{auto.get('group_name')}')",
                    "detail": f"Attendance events are already routed to '{auto.get('group_name')}'. Adding another will broadcast attendance to multiple groups.",
                })

    # 3. Check Meta WhatsApp credentials / configuration problems
    if intent in {"create_group_and_automate", "send_attendance_event", "list_groups", "whatsapp_operation"}:
        tok = str(ctx.get("meta_access_token") or settings.META_WHATSAPP_TOKEN or "").strip()
        if not tok:
            conflicts.append({
                "severity": "error",
                "source": "credentials",
                "title": "Missing META_WHATSAPP_TOKEN",
                "detail": "META_WHATSAPP_TOKEN is not configured on this workspace or in agent-orchestrator/.env; live Meta Graph API calls will fail.",
            })
        pnid = str(ctx.get("meta_phone_number_id") or settings.META_WHATSAPP_PHONE_NUMBER_ID or "").strip()
        if not pnid:
            conflicts.append({
                "severity": "error",
                "source": "credentials",
                "title": "Missing META_WHATSAPP_PHONE_NUMBER_ID",
                "detail": "No phone_number_id is configured on this workspace or in .env.",
            })
        op_path = str((planned_op or {}).get("path") or "")
        waba_id = str(ctx.get("meta_waba_id") or settings.META_WABA_ID or "").strip()
        if any(k in op_path for k in ("{WABA-ID}", "{waba_id}", "message_templates", "/flows")) and not waba_id:
            conflicts.append({
                "severity": "error",
                "source": "credentials",
                "title": "Missing META_WABA_ID",
                "detail": "This WABA-level WhatsApp operation requires meta_waba_id on this workspace or META_WABA_ID in agent-orchestrator/.env.",
            })
        if (planned_op or {}).get("method") in {"DELETE", "POST", "PUT", "PATCH"} and intent == "whatsapp_operation":
            conflicts.append({
                "severity": "warning",
                "source": "api_safety",
                "title": f"Mutating Meta API operation ({planned_op.get('method')} {op_path})",
                "detail": "This operation modifies live Meta WhatsApp Business resources. Review parameters before confirming.",
            })

    return conflicts


def _format_conflict_banner(conflicts: List[Dict[str, str]]) -> str:
    if not conflicts:
        return ""
    lines = ["⚠️ Pre-Implementation Conflict & Problem Check:"]
    for c in conflicts:
        icon = "❌" if c.get("severity") == "error" else "⚠️"
        lines.append(f"{icon} [{c.get('source')}] {c.get('title')}: {c.get('detail')}")
    return "\n".join(lines) + "\n\n"


async def _plan_whatsapp_operation(prompt: str, openapi_matches: List[Dict[str, Any]]) -> Dict[str, Any]:
    """Plan any Meta WhatsApp Cloud API operation grounded in OpenAPI v23.0."""
    low = (prompt or "").lower()
    if "template" in low and not any(w in low for w in ("create", "delete", "send")):
        return {
            "method": "GET",
            "path": "/{WABA-ID}/message_templates",
            "params": {"limit": 25},
            "json_body": None,
            "summary": "List WhatsApp message templates for this WABA",
        }
    if "flow" in low and not any(w in low for w in ("create", "delete", "send", "publish")):
        return {
            "method": "GET",
            "path": "/{WABA-ID}/flows",
            "params": {"limit": 25},
            "json_body": None,
            "summary": "List WhatsApp Flows for this WABA",
        }
    if "business profile" in low or ("profile" in low and "whatsapp" in low):
        return {
            "method": "GET",
            "path": "/{Phone-Number-ID}/whatsapp_business_profile",
            "params": {"fields": "about,address,description,email,websites,vertical"},
            "json_body": None,
            "summary": "Fetch WhatsApp Business Profile details",
        }
    if "qr" in low and not any(w in low for w in ("create", "delete")):
        return {
            "method": "GET",
            "path": "/{Phone-Number-ID}/message_qrdls",
            "params": {},
            "json_body": None,
            "summary": "List WhatsApp QR codes and short links",
        }
    if "phone number" in low or "quality rating" in low:
        return {
            "method": "GET",
            "path": "/{WABA-ID}/phone_numbers",
            "params": {},
            "json_body": None,
            "summary": "List registered WhatsApp Business phone numbers & quality ratings",
        }

    api_key = settings.OPENROUTER_API_KEY or settings.OPENAI_API_KEY
    if api_key and openapi_matches:
        import httpx

        base_url = settings.OPENROUTER_BASE_URL if settings.OPENROUTER_API_KEY else "https://api.openai.com/v1"
        try:
            async with httpx.AsyncClient(timeout=20.0) as client:
                resp = await client.post(
                    f"{base_url.rstrip('/')}/chat/completions",
                    headers={"Authorization": f"Bearer {api_key}"},
                    json={
                        "model": settings.LLM_MODEL or "openai/gpt-4o-mini",
                        "temperature": 0,
                        "max_tokens": 300,
                        "response_format": {"type": "json_object"},
                        "messages": [
                            {
                                "role": "system",
                                "content": (
                                    "You are IntraFlow's Meta WhatsApp OpenAPI planner. "
                                    "Given the user's request and matching Meta OpenAPI v23.0 endpoints, return JSON with: "
                                    "method (GET|POST|PUT|PATCH|DELETE), path (using {Phone-Number-ID} or {WABA-ID} placeholders from the spec), "
                                    "params (dict), json_body (dict or null), summary (short string)."
                                ),
                            },
                            {
                                "role": "user",
                                "content": json.dumps({"prompt": prompt, "openapi_matches": openapi_matches[:6]}),
                            },
                        ],
                    },
                )
            if resp.status_code < 400:
                plan = json.loads(resp.json()["choices"][0]["message"]["content"])
                if isinstance(plan, dict) and plan.get("path"):
                    return plan
        except Exception as exc:
            logger.warning("Dynamic WhatsApp op planner fallback: %s", exc)

    if openapi_matches:
        top = openapi_matches[0]
        return {
            "method": top.get("method", "GET"),
            "path": top.get("path", "/{Phone-Number-ID}/whatsapp_business_profile"),
            "params": {},
            "json_body": None,
            "summary": top.get("summary") or "Matched Meta OpenAPI endpoint",
        }
    return {
        "method": "GET",
        "path": "/{Phone-Number-ID}/whatsapp_business_profile",
        "params": {"fields": "about,address,description,email,websites,vertical"},
        "json_body": None,
        "summary": "Default WhatsApp Business Profile lookup",
    }


def _run_ai_self_tests(
    response: Dict[str, Any],
    workflows_count: int,
    ctx: Dict[str, Any],
) -> Dict[str, Any]:
    """Run automated verification checks on the AI command execution."""
    checks: List[Dict[str, str]] = []
    conflicts = list(response.get("conflicts") or [])
    blocking = [c for c in conflicts if c.get("severity") == "error"]
    warnings = [c for c in conflicts if c.get("severity") != "error"]

    checks.append({
        "name": "workflow_conflict_scan",
        "status": "fail" if blocking else ("warn" if warnings else "pass"),
        "detail": (
            f"Scanned {workflows_count} existing workflow(s); "
            + (f"{len(conflicts)} issue(s) flagged." if conflicts else "no clashes detected.")
        ),
    })

    intent = str(response.get("intent") or "")
    if intent == "whatsapp_operation":
        matches = list(response.get("openapi_matches") or [])
        plan = response.get("plan") or {}
        checks.append({
            "name": "openapi_v23_grounding",
            "status": "pass" if matches and plan.get("path") else "warn",
            "detail": f"Grounded against {len(matches)} Meta OpenAPI v23.0 endpoint(s): {plan.get('method', '')} {plan.get('path', '')}".strip(),
        })

    steps = list(response.get("steps") or [])
    if steps:
        failed_steps = [s for s in steps if s.get("status") in {"error", "blocked"}]
        checks.append({
            "name": "execution_steps_check",
            "status": "fail" if failed_steps else "pass",
            "detail": (
                f"{len(steps) - len(failed_steps)}/{len(steps)} step(s) succeeded."
                if not failed_steps
                else f"Failed/blocked step(s): {', '.join(str(s.get('step')) for s in failed_steps)}"
            ),
        })

    if intent == "feature_request":
        fr = response.get("feature_request") or {}
        checks.append({
            "name": "db_feature_request_persisted",
            "status": "pass" if fr.get("id") and fr.get("proposed_solution") else "fail",
            "detail": f"Saved feature request {fr.get('id', '')} + proposed solution to PostgreSQL.",
        })
    elif intent == "create_workflow":
        wf = response.get("workflow") or {}
        checks.append({
            "name": "workflow_graph_valid",
            "status": "pass" if (wf.get("nodes_count", 0) >= 2) else "warn",
            "detail": f"Workflow '{wf.get('name', 'AI workflow')}' has {wf.get('nodes_count', 0)} node(s) and {wf.get('edges_count', 0)} edge(s).",
        })
        checks.append({
            "name": "db_workflow_persisted",
            "status": "pass" if wf.get("id") else "warn",
            "detail": f"Saved workflow {wf.get('id', 'preview-only')} ({wf.get('status', 'draft')}) to PostgreSQL." if wf.get("id") else "Dry-run preview only (not saved yet).",
        })
    elif intent == "create_group_and_automate":
        rule = response.get("rule") or {}
        checks.append({
            "name": "automation_rule_persisted",
            "status": "pass" if rule.get("group_id") else "fail",
            "detail": f"Saved automation rule for '{rule.get('group_name', 'group')}' ({rule.get('group_id', '')}).",
        })
    elif intent in {"whatsapp_operation", "send_attendance_event", "list_groups"}:
        has_token = bool(str(ctx.get("meta_access_token") or settings.META_WHATSAPP_TOKEN or "").strip())
        has_pnid = bool(str(ctx.get("meta_phone_number_id") or settings.META_WHATSAPP_PHONE_NUMBER_ID or "").strip())
        checks.append({
            "name": "meta_credentials_verified",
            "status": "pass" if (has_token and has_pnid) else "fail",
            "detail": "META_WHATSAPP_TOKEN and phone_number_id configured." if (has_token and has_pnid) else "Missing Meta WhatsApp credentials.",
        })

    passed = sum(1 for c in checks if c["status"] == "pass")
    return {"passed": passed, "total": len(checks), "checks": checks}


def _format_whatsapp_result_human(plan: Dict[str, Any], api_result: Any, prompt: str = "") -> str:
    """Turn a raw Meta Graph API response into a clear, human-readable message."""
    path = str(plan.get("path") or "").lower()
    low_prompt = (prompt or "").lower()
    is_capability_question = bool(re.search(r"\b(what\s+can|how\s+do|how\s+can|explain|capabilities|what\s+does)\b", low_prompt))
    data_list = api_result.get("data") if isinstance(api_result, dict) else None

    if "message_templates" in path and isinstance(data_list, list):
        if is_capability_question:
            count_note = (
                "Right now you have 0 templates in this account."
                if not data_list
                else f"Right now you have {len(data_list)} template(s) in this account."
            )
            return (
                "With WhatsApp Message Templates in IntraFlow, you can:\n"
                "• Create & submit `UTILITY`, `MARKETING`, or `AUTHENTICATION` templates to Meta for approval\n"
                "• Send approved templates to customers even outside the 24-hour reply window (order updates, payment reminders, OTPs)\n"
                "• Track approval status (`APPROVED`, `PENDING`, `REJECTED`) and use dynamic variables like `{{1}}`, `{{2}}`\n\n"
                f"{count_note} Open **Templates** or ask me to draft & submit one for you."
            )
        if not data_list:
            return "You don't have any WhatsApp message templates in this account yet. You can create one in Templates or ask me to draft one."
        preview = ", ".join(
            f"{t.get('name')} ({t.get('status', 'unknown')})" for t in data_list[:8] if isinstance(t, dict)
        )
        return f"Found {len(data_list)} WhatsApp message template(s): {preview}."

    if "/flows" in path and isinstance(data_list, list):
        if not data_list:
            return "No WhatsApp Flows are created in this account yet."
        preview = ", ".join(
            f"{f.get('name')} ({f.get('status', 'DRAFT')})" for f in data_list[:8] if isinstance(f, dict)
        )
        return f"Found {len(data_list)} WhatsApp Flow(s): {preview}."

    if "whatsapp_business_profile" in path and isinstance(data_list, list):
        prof = data_list[0] if data_list and isinstance(data_list[0], dict) else {}
        if not prof:
            return "WhatsApp Business Profile is connected, but no profile fields are filled out yet."
        parts = [f"{k.replace('_', ' ').title()}: {v}" for k, v in prof.items() if v and k != "messaging_product"]
        return "Your WhatsApp Business Profile is active" + (f" — {', '.join(parts)}." if parts else ".")

    if "phone_numbers" in path and isinstance(data_list, list):
        if not data_list:
            return "No phone numbers found in this WhatsApp Business Account."
        items = [
            f"{p.get('display_phone_number')} ({p.get('verified_name', '')} · {p.get('status') or p.get('platform_type', 'active')})"
            for p in data_list[:6]
            if isinstance(p, dict)
        ]
        return f"Found {len(data_list)} phone number(s): {'; '.join(items)}."

    if "message_qrdls" in path and isinstance(data_list, list):
        if not data_list:
            return "No WhatsApp QR codes have been created for this number yet."
        return f"Found {len(data_list)} WhatsApp QR code(s) for this number."

    summary = str(plan.get("summary") or "WhatsApp operation").strip()
    if isinstance(data_list, list):
        return f"{summary} completed — returned {len(data_list)} item(s)."
    return f"{summary} completed successfully."


@router.post("/command")
async def run_ai_command(
    request: AICommandRequest,
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Dict[str, Any]:
    """Execute a ChatGPT-style natural-language command, run AI self-tests, and persist session history."""
    tenant = await db.get(Tenant, UUID(str(current_user["tenant_id"])))
    if tenant is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tenant not found")

    ctx = dict(tenant.context or {})
    workflows = list((await db.execute(select(Workflow).where(Workflow.tenant_id == tenant.id))).scalars().all())

    session: Optional[AICommandSession] = None
    if request.session_id:
        try:
            sess_uuid = UUID(request.session_id)
            session = (
                await db.execute(
                    select(AICommandSession).where(
                        AICommandSession.id == sess_uuid,
                        AICommandSession.tenant_id == tenant.id,
                    )
                )
            ).scalar_one_or_none()
        except ValueError:
            session = None
    if session is None:
        title = request.prompt.strip().replace("\n", " ")[:80] or "New AI Session"
        session = AICommandSession(
            tenant_id=tenant.id,
            user_email=str(current_user.get("email") or ""),
            title=title,
        )
        db.add(session)
        await db.flush()

    db.add(
        AICommandMessage(
            session_id=session.id,
            tenant_id=tenant.id,
            role="user",
            content=request.prompt.strip(),
            intent=None,
            payload={"execute": request.execute},
        )
    )

    compiled_graph = build_intraflow_graph(
        execute_fn=lambda: _execute_ai_command_core(request, current_user, tenant, ctx, workflows, db),
        self_test_fn=lambda res: _run_ai_self_tests(res, len(workflows), ctx),
    )
    graph_out = await compiled_graph.ainvoke({
        "prompt": request.prompt,
        "execute": request.execute,
        "tenant_name": tenant.name,
        "workflows_count": len(workflows),
    })
    response = dict(graph_out.get("response") or {})
    response["session_id"] = str(session.id)

    payload_copy = {k: v for k, v in response.items() if k not in {"reply", "intent", "session_id"}}
    session.updated_at = datetime.utcnow()
    db.add(
        AICommandMessage(
            session_id=session.id,
            tenant_id=tenant.id,
            role="assistant",
            content=str(response.get("reply") or ""),
            intent=str(response.get("intent") or "general"),
            payload=payload_copy,
        )
    )
    await db.commit()
    return response


@router.post("/command/stream")
async def stream_ai_command(
    request: AICommandRequest,
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Stream live processing steps (SSE) for the ChatGPT-like AI workspace, then persist and return final result."""
    tenant = await db.get(Tenant, UUID(str(current_user["tenant_id"])))
    if tenant is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tenant not found")

    async def event_stream():
        queue: asyncio.Queue[Dict[str, Any]] = asyncio.Queue()

        async def emit(event: Dict[str, Any]) -> None:
            await queue.put(event)

        async def worker() -> None:
            try:
                ctx = dict(tenant.context or {})
                await emit({"type": "step", "step": "load_workspace", "status": "running", "label": "Loading workspace context & existing workflows..."})
                workflows = list((await db.execute(select(Workflow).where(Workflow.tenant_id == tenant.id))).scalars().all())
                await emit({"type": "step", "step": "load_workspace", "status": "ok", "label": f"Loaded {len(workflows)} existing workflow(s) for conflict scan"})

                session: Optional[AICommandSession] = None
                if request.session_id:
                    try:
                        sess_uuid = UUID(request.session_id)
                        session = (
                            await db.execute(
                                select(AICommandSession).where(
                                    AICommandSession.id == sess_uuid,
                                    AICommandSession.tenant_id == tenant.id,
                                )
                            )
                        ).scalar_one_or_none()
                    except ValueError:
                        session = None
                if session is None:
                    title = request.prompt.strip().replace("\n", " ")[:80] or "New AI Session"
                    session = AICommandSession(
                        tenant_id=tenant.id,
                        user_email=str(current_user.get("email") or ""),
                        title=title,
                    )
                    db.add(session)
                    await db.flush()

                db.add(
                    AICommandMessage(
                        session_id=session.id,
                        tenant_id=tenant.id,
                        role="user",
                        content=request.prompt.strip(),
                        intent=None,
                        payload={"execute": request.execute},
                    )
                )

                compiled_graph = build_intraflow_graph(
                    execute_fn=lambda: _execute_ai_command_core(request, current_user, tenant, ctx, workflows, db, emit=emit),
                    self_test_fn=lambda res: _run_ai_self_tests(res, len(workflows), ctx),
                    emit_fn=emit,
                )
                graph_out = await compiled_graph.ainvoke({
                    "prompt": request.prompt,
                    "execute": request.execute,
                    "tenant_name": tenant.name,
                    "workflows_count": len(workflows),
                })
                response = dict(graph_out.get("response") or {})
                response["session_id"] = str(session.id)

                payload_copy = {k: v for k, v in response.items() if k not in {"reply", "intent", "session_id"}}
                session.updated_at = datetime.utcnow()
                db.add(
                    AICommandMessage(
                        session_id=session.id,
                        tenant_id=tenant.id,
                        role="assistant",
                        content=str(response.get("reply") or ""),
                        intent=str(response.get("intent") or "general"),
                        payload=payload_copy,
                    )
                )
                await db.commit()
                await queue.put({"type": "done", "data": response})
            except Exception as exc:
                logger.exception("Streaming AI command error")
                await queue.put({"type": "error", "detail": str(exc)})

        task = asyncio.create_task(worker())
        while True:
            item = await queue.get()
            yield f"data: {json.dumps(item, default=str)}\n\n"
            if item.get("type") in {"done", "error"}:
                break
        await task

    return StreamingResponse(event_stream(), media_type="text/event-stream")


async def _execute_ai_command_core(
    request: AICommandRequest,
    current_user: Dict[str, Any],
    tenant: Tenant,
    ctx: Dict[str, Any],
    workflows: List[Workflow],
    db: AsyncSession,
    emit: Optional[Callable[[Dict[str, Any]], Awaitable[None]]] = None,
) -> Dict[str, Any]:
    async def _emit(step: str, status_val: str, label: str) -> None:
        if emit is not None:
            await emit({"type": "step", "step": step, "status": status_val, "label": label})

    pnid = str(ctx.get("meta_phone_number_id") or "").strip() or None
    await _emit("parse_intent", "running", "Understanding request & routing intent...")
    parsed = await _parse_command_with_ai(request.prompt)
    intent = str(parsed.get("intent") or "query")
    await _emit("parse_intent", "ok", f"Detected intent: {intent}")

    await _emit("conflict_scan", "running", f"Scanning {len(workflows)} existing workflow(s) & credentials for clashes...")
    conflicts = _analyze_command_conflicts(request.prompt, parsed, workflows, ctx)
    conflict_banner = _format_conflict_banner(conflicts)
    await _emit(
        "conflict_scan",
        "warn" if conflicts else "ok",
        f"Conflict scan complete: {len(conflicts)} issue(s) found" if conflicts else "No workflow or credential clashes found",
    )
    steps: List[Dict[str, Any]] = []

    if intent == "create_workflow":
        await _emit("generate_workflow", "running", "Designing WhatsApp workflow nodes & edges...")
        from src.workflow.ai import draft_workflow, normalize_draft

        draft: Dict[str, Any]
        try:
            draft = await draft_workflow(request.prompt, business=ctx)
            steps.append({"step": "generate_workflow_ai", "status": "ok"})
        except Exception:
            clean_title = re.sub(r"^(create|build|make|setup|design|add|generate)\s+(a|an)?\s*(whatsapp)?\s*workflow\s*(for|to)?\s*", "", request.prompt.strip(), flags=re.I).strip() or "WhatsApp Automation"
            low_goal = clean_title.lower()
            has_order = any(k in low_goal for k in ("order", "delivery", "track", "status"))
            fallback_nodes = [
                {"id": "start", "type": "trigger", "data": {"label": f"Customer message: {clean_title[:60]}"}},
            ]
            fallback_edges = []
            if has_order:
                fallback_nodes.extend([
                    {"id": "check_order", "type": "condition", "data": {"label": "Order inquiry?", "condition": "order, ord-, track, status, delivery", "condition_mode": "keywords"}},
                    {"id": "lookup_order", "type": "action", "data": {"label": "Lookup Order Status", "action": "lookup_order"}},
                    {"id": "support_agent", "type": "agent", "data": {"label": "Workspace Support Specialist", "agent_type": "customer_support", "message": request.prompt.strip()[:200]}},
                ])
                fallback_edges.extend([
                    {"source": "start", "target": "check_order"},
                    {"source": "check_order", "target": "lookup_order"},
                    {"source": "check_order", "target": "support_agent"},
                ])
            else:
                agent_role = "product_search" if any(k in low_goal for k in ("product", "stock", "price", "catalog")) else "customer_support"
                fallback_nodes.append(
                    {"id": "specialist", "type": "agent", "data": {"label": "Workspace AI Specialist", "agent_type": agent_role, "message": request.prompt.strip()[:200]}}
                )
                fallback_edges.append({"source": "start", "target": "specialist"})
            draft = normalize_draft({
                "name": clean_title[:80].title(),
                "description": request.prompt.strip()[:300],
                "nodes": fallback_nodes,
                "edges": fallback_edges,
            })
            steps.append({"step": "generate_workflow_fallback", "status": "ok"})

        nodes = list((draft.get("definition") or {}).get("nodes") or [])
        edges = list((draft.get("definition") or {}).get("edges") or [])
        await _emit("generate_workflow", "ok", f"Built '{draft['name']}' ({len(nodes)} nodes, {len(edges)} edges)")

        blocking_errors = [c for c in conflicts if c.get("severity") == "error"]
        if not request.execute or blocking_errors:
            steps.append({"step": "save_workflow", "status": "preview" if not blocking_errors else "blocked"})
            wf_info = {
                "name": draft["name"],
                "description": draft.get("description", ""),
                "status": "draft",
                "nodes_count": len(nodes),
                "edges_count": len(edges),
                "definition": draft["definition"],
            }
            return {
                "intent": intent,
                "reply": f"{conflict_banner}Drafted WhatsApp workflow *{draft['name']}* ({len(nodes)} nodes, {len(edges)} edges). Review steps and click Execute Live to save.",
                "workflow": wf_info,
                "conflicts": conflicts,
                "workflows_checked": len(workflows),
                "steps": steps,
            }

        await _emit("save_workflow", "running", f"Saving workflow '{draft['name']}' to PostgreSQL...")
        wf = Workflow(
            tenant_id=tenant.id,
            name=draft["name"],
            description=draft.get("description", ""),
            definition=draft["definition"],
            status=WorkflowStatus.DRAFT,
        )
        db.add(wf)
        await db.flush()
        steps.append({"step": "save_workflow", "status": "ok"})
        await _emit("save_workflow", "ok", f"Saved workflow '{wf.name}' ({wf.id})")

        wf_info = {
            "id": str(wf.id),
            "name": wf.name,
            "description": wf.description or "",
            "status": getattr(wf.status, "value", str(wf.status)),
            "version": wf.version,
            "nodes_count": len(nodes),
            "edges_count": len(edges),
            "definition": wf.definition,
        }
        return {
            "intent": intent,
            "reply": (
                f"{conflict_banner}Created WhatsApp workflow *{wf.name}* (ID: `{wf.id}`, status: `{wf_info['status']}`).\n"
                f"• Nodes: {len(nodes)} · Edges: {len(edges)}\n"
                "• You can inspect or activate it in **Workflows**."
            ),
            "workflow": wf_info,
            "conflicts": conflicts,
            "workflows_checked": len(workflows),
            "steps": steps,
        }

    if intent == "whatsapp_operation":
        await _emit("openapi_lookup", "running", "Searching Meta Business Messaging OpenAPI v23.0...")
        op_query = str(parsed.get("operation_query") or request.prompt).strip()
        openapi_matches = search_meta_openapi(op_query, limit=8)
        plan = await _plan_whatsapp_operation(request.prompt, openapi_matches)
        conflicts = _analyze_command_conflicts(request.prompt, parsed, workflows, ctx, planned_op=plan)
        conflict_banner = _format_conflict_banner(conflicts)
        blocking_errors = [c for c in conflicts if c.get("severity") == "error"]

        if blocking_errors or not request.execute:
            steps.append({"step": "conflict_and_openapi_check", "status": "blocked" if blocking_errors else "preview"})
            reply = (
                f"{conflict_banner}"
                f"Planned Meta WhatsApp Operation: `{plan.get('method')} {plan.get('path')}`\n"
                f"Summary: {plan.get('summary')}"
            )
            return {
                "intent": intent,
                "reply": reply,
                "plan": plan,
                "openapi_matches": openapi_matches[:5],
                "conflicts": conflicts,
                "workflows_checked": len(workflows),
                "steps": steps,
            }

        try:
            api_result = await MetaWhatsAppClient.from_business(ctx).call_graph_api(
                method=str(plan.get("method") or "GET"),
                path=str(plan.get("path") or ""),
                params=plan.get("params") if isinstance(plan.get("params"), dict) else None,
                json_body=plan.get("json_body") if isinstance(plan.get("json_body"), dict) else None,
                phone_number_id=pnid,
            )
            steps.append({"step": "execute_meta_openapi", "status": "ok"})
            human_reply = _format_whatsapp_result_human(plan, api_result, request.prompt)
            await _emit("execute_meta_openapi", "ok", human_reply)
            return {
                "intent": intent,
                "reply": f"{conflict_banner}{human_reply}",
                "plan": plan,
                "result": api_result,
                "openapi_matches": openapi_matches[:5],
                "conflicts": conflicts,
                "workflows_checked": len(workflows),
                "steps": steps,
            }
        except Exception as exc:
            steps.append({"step": "execute_meta_openapi", "status": "error", "error": str(exc)})
            return {
                "intent": intent,
                "reply": f"{conflict_banner}Planned `{plan.get('method')} {plan.get('path')}`, but Meta API returned an error: {exc}",
                "plan": plan,
                "openapi_matches": openapi_matches[:5],
                "conflicts": conflicts,
                "workflows_checked": len(workflows),
                "steps": steps,
            }

    if intent == "create_group_and_automate":
        group_name = str(parsed.get("group_name") or "Staff Attendance").strip()[:128]
        phones = [str(p).strip() for p in (parsed.get("phones") or _extract_phones(request.prompt)) if str(p).strip()]
        attendance_auto = bool(parsed.get("attendance_automation", True))
        client = MetaWhatsAppClient.from_business(ctx)

        group_id = ""
        invite_link = ""
        meta_error = None
        try:
            created = await client.create_group(
                subject=group_name,
                description=f"Automated group created by {tenant.name} via IntraFlow AI",
                join_approval_mode="auto_approve",
                phone_number_id=pnid,
            )
            group_id = str(created.get("id") or (created.get("data") or {}).get("id") or "")
            invite_link = str(created.get("invite_link") or (created.get("data") or {}).get("invite_link") or "")
            if group_id and not invite_link:
                try:
                    invite_link = await client.get_group_invite_link(group_id)
                except Exception:
                    pass
            steps.append({"step": "create_meta_group", "status": "ok", "group_id": group_id, "invite_link": invite_link})
        except Exception as exc:
            meta_error = str(exc)
            group_id = f"local-group-{uuid.uuid4().hex[:8]}"
            steps.append({"step": "create_meta_group", "status": "error", "error": meta_error})

        invites: List[Dict[str, Any]] = []
        for phone in phones:
            if invite_link:
                try:
                    await client.send_text_message(
                        to=phone,
                        text=f"Hi! You have been invited to the WhatsApp group *{group_name}*. Join here: {invite_link}",
                        phone_number_id=pnid,
                    )
                    invites.append({"phone": phone, "sent": True})
                except Exception as exc:
                    invites.append({"phone": phone, "sent": False, "error": str(exc)})
            else:
                invites.append({"phone": phone, "sent": False, "reason": "no_invite_link"})
        if phones:
            steps.append({"step": "invite_participants", "status": "ok" if invite_link else "skipped", "invites": invites})

        automations = list(ctx.get("group_automations") or [])
        rule = {
            "id": str(uuid.uuid4())[:8],
            "group_id": group_id,
            "group_name": group_name,
            "invite_link": invite_link,
            "phones": phones,
            "event": "attendance_checkin_checkout" if attendance_auto else "custom",
            "enabled": True,
            "created_at": datetime.utcnow().isoformat(),
        }
        automations.append(rule)
        ctx["group_automations"] = automations
        tenant.context = ctx
        await db.commit()
        steps.append({"step": "save_automation", "status": "ok", "rule": rule})

        if meta_error:
            reply = (
                f"Saved group automation rule for *{group_name}* ({len(phones)} number(s): {', '.join(phones) or 'none'}), "
                f"but Meta Cloud API returned: {meta_error}. Note: Meta Groups API requires WhatsApp Groups API access on the WABA; "
                "invite links are sent automatically once Meta group creation succeeds."
            )
        else:
            reply = (
                f"Created WhatsApp group *{group_name}* (ID: `{group_id}`)"
                + (f"\n• Invite link: {invite_link}" if invite_link else "")
                + (f"\n• Sent group invite to: {', '.join(phones)}" if phones else "")
                + ("\n• Enabled automatic **Attendance Check-In & Check-Out** notifications to this group." if attendance_auto else "")
            )
        return {
            "intent": intent,
            "reply": f"{conflict_banner}{reply}",
            "rule": rule,
            "invites": invites,
            "conflicts": conflicts,
            "workflows_checked": len(workflows),
            "steps": steps,
        }

    if intent == "send_attendance_event":
        res = await _dispatch_attendance_to_groups(
            tenant,
            AttendanceEventRequest(
                employee_name=str(parsed.get("employee_name") or "Staff Member"),
                event_type=str(parsed.get("event_type") or "check_in"),
            ),
        )
        return {
            "intent": intent,
            "reply": f"{conflict_banner}Processed {res['event']} for *{parsed.get('employee_name') or 'Staff Member'}* across {res['targets']} group(s).",
            "result": res,
            "conflicts": conflicts,
            "workflows_checked": len(workflows),
        }

    if intent == "list_groups":
        automations = list(ctx.get("group_automations") or [])
        live_groups: List[Dict[str, Any]] = []
        try:
            live_groups = await MetaWhatsAppClient.from_business(ctx).list_groups(phone_number_id=pnid)
        except Exception:
            pass
        lines = [f"• *{a.get('group_name')}* (`{a.get('group_id')}`) — event: `{a.get('event')}`" for a in automations]
        reply = "Configured Group Automations:\n" + ("\n".join(lines) if lines else "No group automations configured yet.")
        return {
            "intent": intent,
            "reply": f"{conflict_banner}{reply}",
            "automations": automations,
            "live_groups": live_groups,
            "conflicts": conflicts,
            "workflows_checked": len(workflows),
        }

    if intent == "feature_request":
        feasible = bool(parsed.get("feasible", True))
        proposed_solution = str(
            parsed.get("proposed_solution")
            or f"Build a custom connector/workflow node for: {request.prompt.strip()[:160]}"
        ).strip()
        fr = FeatureRequest(
            tenant_id=tenant.id,
            user_email=str(current_user.get("email") or ""),
            prompt=request.prompt.strip(),
            feasible=feasible,
            proposed_solution=proposed_solution,
            status="pending",
        )
        db.add(fr)
        await db.commit()
        await db.refresh(fr)
        req_entry = {
            "id": str(fr.id),
            "tenant_id": str(tenant.id),
            "tenant_name": tenant.name,
            "tenant_slug": tenant.slug,
            "user_email": fr.user_email,
            "prompt": fr.prompt,
            "feasible": fr.feasible,
            "proposed_solution": fr.proposed_solution,
            "status": fr.status,
            "created_at": fr.created_at.isoformat(),
        }
        reply = (
            f"This capability isn't built in IntraFlow yet, {'but it can be implemented' if feasible else 'and may have platform constraints'}.\n\n"
            f"Proposed Solution:\n{proposed_solution}\n\n"
            "✅ Logged this chat request and proposed solution for the IntraFlow Admin team."
        )
        return {
            "intent": "feature_request",
            "reply": f"{conflict_banner}{reply}",
            "feature_request": req_entry,
            "conflicts": conflicts,
            "workflows_checked": len(workflows),
            "steps": [{"step": "log_to_admin_profile", "status": "ok"}],
        }

    if intent == "feature_request":
        feasible = bool(parsed.get("feasible", True))
        proposed_solution = str(
            parsed.get("proposed_solution")
            or f"Build a custom connector/workflow node for: {request.prompt.strip()[:160]}"
        ).strip()
        req_entry = {
            "id": str(fr.id),
            "tenant_id": str(tenant.id),
            "tenant_name": tenant.name,
            "tenant_slug": tenant.slug,
            "user_email": fr.user_email,
            "prompt": fr.prompt,
            "feasible": fr.feasible,
            "proposed_solution": fr.proposed_solution,
            "status": fr.status,
            "created_at": fr.created_at.isoformat(),
        }
        reply = (
            f"This capability isn't built in IntraFlow yet, {'but it can be implemented' if feasible else 'and may have platform constraints'}.\n\n"
            f"Proposed Solution:\n{proposed_solution}\n\n"
            "✅ Logged this chat request and proposed solution for the IntraFlow Admin team."
        )
        return {
            "intent": "feature_request",
            "reply": f"{conflict_banner}{reply}",
            "feature_request": req_entry,
            "conflicts": conflicts,
            "workflows_checked": len(workflows),
            "steps": [{"step": "log_to_admin_profile", "status": "ok"}],
        }

    if intent == "out_of_scope":
        steps.append({"step": "intraflow_scope_guard", "status": "blocked"})
        return {
            "intent": "out_of_scope",
            "reply": (
                "I'm the **IntraFlow Workspace AI** — I only handle IntraFlow & WhatsApp Business operations "
                "(workflows, Meta templates & flows, WhatsApp groups, attendance rules, product/order queries, and feature requests). "
                "General coding or off-topic requests are blocked by the workspace scope guard."
            ),
            "conflicts": conflicts,
            "workflows_checked": len(workflows),
            "steps": steps,
        }

    # Product search or general assistant query
    mcp_cfg = dict(ctx.get("client_mcp") or {})
    if intent == "search_products" and mcp_cfg.get("url") and mcp_cfg.get("secret"):
        try:
            from src.services.client_mcp_service import ClientMCPClient, mint_client_mcp_jwt

            q = str(parsed.get("query") or request.prompt)
            tok = mint_client_mcp_jwt(
                secret=mcp_cfg["secret"],
                tenant_id=str(mcp_cfg.get("tenant_id") or "default"),
                issuer=str(mcp_cfg.get("issuer") or "intraflow"),
                audience=str(mcp_cfg.get("audience") or "inventory-manager-mcp"),
                subject="ai-command-bar",
                is_customer=True,
                customer_id="dashboard-admin",
                customer_name="Workspace Admin",
                store_id=mcp_cfg.get("store_id"),
                permissions=list(mcp_cfg.get("default_permissions") or ["products"]),
            )
            data = await ClientMCPClient(mcp_cfg["url"], tok).call_tool("search_products", {"search": q, "limit": 15})
            items = data.get("result", []) if isinstance(data, dict) else []
            summary = "\n".join(f"• {it.get('name')} (SKU: {it.get('sku')}, Stock: {it.get('available_quantity')})" for it in items[:10])
            return {"intent": "search_products", "reply": summary or f"No products found for '{q}'.", "items": items}
        except Exception as exc:
            logger.warning("AI command MCP search failed: %s", exc)

    from src.agents.orchestrator import AgentOrchestrator
    from src.agents.catalog import enabled_map

    res = await AgentOrchestrator().process_message(
        user_id=str(current_user.get("user_id") or "admin"),
        message=request.prompt,
        context={"business": ctx, "enabled_agents": enabled_map(ctx)},
    )
    clean_reply, _ = sanitize_agent_output(res.get("response") or "Done.", business=ctx, mode="workspace")
    return {"intent": intent, "reply": clean_reply, "conflicts": conflicts, "workflows_checked": len(workflows)}


@router.get("/rules")
async def get_ai_system_rules(
    _: Dict[str, Any] = Depends(get_current_user),
) -> Dict[str, Any]:
    """Return the active IntraFlow system rules & embedded skills enforced by the LangGraph agent."""
    return {"rules": load_system_rules()}


@router.get("/sessions")
async def list_ai_sessions(
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Dict[str, Any]:
    """List all persisted AI Command Bar chat sessions for the current tenant."""
    tenant_id = UUID(str(current_user["tenant_id"]))
    sessions = (
        await db.execute(
            select(AICommandSession)
            .where(AICommandSession.tenant_id == tenant_id)
            .order_by(AICommandSession.updated_at.desc())
        )
    ).scalars().all()
    counts = dict(
        (
            await db.execute(
                select(AICommandMessage.session_id, func.count(AICommandMessage.id))
                .where(AICommandMessage.tenant_id == tenant_id)
                .group_by(AICommandMessage.session_id)
            )
        ).all()
    )
    return {
        "items": [
            {
                "id": str(s.id),
                "title": s.title,
                "user_email": s.user_email,
                "message_count": int(counts.get(s.id, 0)),
                "created_at": s.created_at.isoformat(),
                "updated_at": s.updated_at.isoformat(),
            }
            for s in sessions
        ]
    }


@router.post("/sessions")
async def create_ai_session(
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Dict[str, Any]:
    """Create a new blank AI Command Bar chat session."""
    tenant_id = UUID(str(current_user["tenant_id"]))
    session = AICommandSession(
        tenant_id=tenant_id,
        user_email=str(current_user.get("email") or ""),
        title="New AI Session",
    )
    db.add(session)
    await db.commit()
    await db.refresh(session)
    return {
        "id": str(session.id),
        "title": session.title,
        "user_email": session.user_email,
        "message_count": 0,
        "created_at": session.created_at.isoformat(),
        "updated_at": session.updated_at.isoformat(),
    }


@router.get("/sessions/{session_id}")
async def get_ai_session(
    session_id: UUID,
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Dict[str, Any]:
    """Return a single AI Command Bar session with full message history, steps, and AI test reports."""
    tenant_id = UUID(str(current_user["tenant_id"]))
    session = (
        await db.execute(
            select(AICommandSession).where(
                AICommandSession.id == session_id,
                AICommandSession.tenant_id == tenant_id,
            )
        )
    ).scalar_one_or_none()
    if session is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Session not found")
    msgs = (
        await db.execute(
            select(AICommandMessage)
            .where(AICommandMessage.session_id == session.id)
            .order_by(AICommandMessage.created_at.asc())
        )
    ).scalars().all()
    return {
        "id": str(session.id),
        "title": session.title,
        "user_email": session.user_email,
        "created_at": session.created_at.isoformat(),
        "updated_at": session.updated_at.isoformat(),
        "messages": [
            {
                "id": str(m.id),
                "role": m.role,
                "content": m.content,
                "intent": m.intent,
                "created_at": m.created_at.isoformat(),
                **(m.payload or {}),
            }
            for m in msgs
        ],
    }


@router.delete("/sessions/{session_id}")
async def delete_ai_session(
    session_id: UUID,
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Dict[str, Any]:
    """Delete an AI Command Bar chat session."""
    tenant_id = UUID(str(current_user["tenant_id"]))
    session = (
        await db.execute(
            select(AICommandSession).where(
                AICommandSession.id == session_id,
                AICommandSession.tenant_id == tenant_id,
            )
        )
    ).scalar_one_or_none()
    if session is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Session not found")
    await db.delete(session)
    await db.commit()
    return {"deleted": True, "id": str(session_id)}


@router.post("/attendance-event")
async def trigger_attendance_event(
    request: AttendanceEventRequest,
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Dict[str, Any]:
    """Send a check-in or check-out attendance notification to the tenant's configured WhatsApp group."""
    tenant = await db.get(Tenant, UUID(str(current_user["tenant_id"])))
    if tenant is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tenant not found")
    return await _dispatch_attendance_to_groups(tenant, request)


@router.post("/webhooks/attendance/{tenant_slug}")
async def attendance_webhook(
    tenant_slug: str,
    request: AttendanceEventRequest,
    x_webhook_secret: Optional[str] = Header(default=None),
    db: AsyncSession = Depends(get_db),
) -> Dict[str, Any]:
    """External webhook for POS / Salary Book to push attendance check-in & check-out to WhatsApp groups."""
    res = await db.execute(select(Tenant).where(Tenant.slug == tenant_slug))
    tenant = res.scalar_one_or_none()
    if tenant is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tenant not found")

    expected = str((tenant.context or {}).get("attendance_webhook_secret") or "").strip()
    if expected and x_webhook_secret != expected:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid webhook secret")
    return await _dispatch_attendance_to_groups(tenant, request)
