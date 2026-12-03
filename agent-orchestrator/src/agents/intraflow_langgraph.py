"""LangGraph-powered IntraFlow AI Agent grounded in BaseIntraFlowAgent, skills, MCP, and conflict guards."""

from __future__ import annotations

from functools import lru_cache
from typing import Any, Awaitable, Callable, Dict, List, Optional, TypedDict

from langgraph.graph import END, StateGraph

from src.agents.base import BaseIntraFlowAgent


class IntraFlowAgentState(TypedDict, total=False):
    prompt: str
    execute: bool
    tenant_name: str
    workflows_count: int
    rules_applied: List[str]
    graph_trace: List[Dict[str, str]]
    system_prompt: str
    response: Dict[str, Any]


class IntraFlowCommandAgent(BaseIntraFlowAgent):
    """Dynamic, prompt-driven LangGraph agent for IntraFlow operations."""

    agent_id = "intraflow_command"
    name = "IntraFlow Command Agent"
    description = (
        "Orchestrates WhatsApp Cloud API operations, workflow creation, group automations, "
        "Client MCP queries, and feature-request logging with pre-execution conflict checks."
    )
    skill_names = []  # Empty = dynamically load all skills from src/skills/*.md

    def __init__(
        self,
        execute_fn: Optional[Callable[[], Awaitable[Dict[str, Any]]]] = None,
        self_test_fn: Optional[Callable[[Dict[str, Any]], Dict[str, Any]]] = None,
        emit_fn: Optional[Callable[[Dict[str, Any]], Awaitable[None]]] = None,
    ):
        self.execute_fn = execute_fn
        self.self_test_fn = self_test_fn
        self.emit_fn = emit_fn

    def compile_graph(self):
        """Compile the LangGraph StateGraph around IntraFlow's rules, execution, and self-tests."""
        agent = self

        async def node_load_rules(state: IntraFlowAgentState) -> IntraFlowAgentState:
            rules = load_system_rules()
            rule_ids = [r["id"] for r in rules]
            sys_prompt = agent.build_system_prompt(state.get("response") or {})
            trace = list(state.get("graph_trace") or [])
            trace.append({
                "node": "load_system_rules",
                "status": "ok",
                "detail": f"Loaded {len(rules)} rules & {len(agent.load_skills())} dynamic skills",
            })
            if agent.emit_fn:
                await agent.emit_fn({
                    "type": "step",
                    "step": "langgraph_rules",
                    "status": "ok",
                    "label": f"LangGraph: Loaded {len(rules)} IntraFlow rules & skills",
                })
            return {"rules_applied": rule_ids, "system_prompt": sys_prompt, "graph_trace": trace}

        async def node_execute_and_guard(state: IntraFlowAgentState) -> IntraFlowAgentState:
            if agent.execute_fn is None:
                return {"response": {"intent": "general", "reply": "No executor configured."}}
            res = await agent.execute_fn()
            trace = list(state.get("graph_trace") or [])
            trace.append({
                "node": "conflict_guard_and_execute",
                "status": "warn" if res.get("conflicts") else "ok",
                "detail": f"Intent={res.get('intent')} · Conflicts={len(res.get('conflicts') or [])}",
            })
            return {"response": res, "graph_trace": trace}

        async def node_self_test(state: IntraFlowAgentState) -> IntraFlowAgentState:
            res = dict(state.get("response") or {})
            test_report = agent.self_test_fn(res) if agent.self_test_fn else {"passed": 0, "total": 0, "checks": []}
            res["test_report"] = test_report
            trace = list(state.get("graph_trace") or [])
            trace.append({
                "node": "ai_self_test",
                "status": "ok",
                "detail": f"{test_report['passed']}/{test_report['total']} checks passed",
            })
            res["langgraph_trace"] = trace
            res["rules_applied"] = state.get("rules_applied") or []
            if agent.emit_fn:
                await agent.emit_fn({
                    "type": "step",
                    "step": "ai_self_test",
                    "status": "ok",
                    "label": f"AI self-test: {test_report['passed']}/{test_report['total']} checks passed",
                })
            return {"response": res, "graph_trace": trace}

        graph = StateGraph(IntraFlowAgentState)
        graph.add_node("load_system_rules", node_load_rules)
        graph.add_node("conflict_guard_and_execute", node_execute_and_guard)
        graph.add_node("ai_self_test", node_self_test)

        graph.set_entry_point("load_system_rules")
        graph.add_edge("load_system_rules", "conflict_guard_and_execute")
        graph.add_edge("conflict_guard_and_execute", "ai_self_test")
        graph.add_edge("ai_self_test", END)

        return graph.compile()

    async def run(self, state: Dict[str, Any]) -> Dict[str, Any]:
        """Run the compiled LangGraph agent."""
        compiled = self.compile_graph()
        return await compiled.ainvoke(state)


@lru_cache(maxsize=1)
def load_system_rules() -> List[Dict[str, str]]:
    """Dynamically load IntraFlow's core rules + all embedded markdown skills."""
    agent = IntraFlowCommandAgent()
    skills = agent.load_skills()
    rules = [
        {
            "id": "conflict_guard",
            "title": "Pre-Implementation Workflow & Credential Guard",
            "detail": "Always scan active tenant workflows, group automations, and Meta credentials before executing changes.",
        },
        {
            "id": "openapi_grounding",
            "title": "Meta OpenAPI v23.0 Grounding",
            "detail": "Discover and validate Meta WhatsApp Cloud API endpoints via search_meta_openapi before execution.",
        },
        {
            "id": "tenant_isolation",
            "title": "Tenant & Client MCP Isolation",
            "detail": "Scope all workflows, sessions, groups, and product MCP queries strictly to the active tenant_id.",
        },
        {
            "id": "feature_request_logging",
            "title": "Admin Feature Request Capture",
            "detail": "Log unimplemented user requests with feasibility and proposed technical solutions to PostgreSQL.",
        },
    ]
    for sk in skills:
        rules.append({
            "id": f"skill:{sk['id']}",
            "title": sk["title"],
            "detail": sk["content"][:220],
        })
    return rules


def build_intraflow_graph(
    execute_fn: Callable[[], Awaitable[Dict[str, Any]]],
    self_test_fn: Callable[[Dict[str, Any]], Dict[str, Any]],
    emit_fn: Optional[Callable[[Dict[str, Any]], Awaitable[None]]] = None,
):
    """Build and compile the IntraFlowCommandAgent LangGraph."""
    return IntraFlowCommandAgent(
        execute_fn=execute_fn,
        self_test_fn=self_test_fn,
        emit_fn=emit_fn,
    ).compile_graph()
