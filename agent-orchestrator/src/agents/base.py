"""Abstract base class for all dynamic, prompt-driven IntraFlow agents."""

from __future__ import annotations

from abc import ABC, abstractmethod
from pathlib import Path
from typing import Any, Dict, List

SKILLS_DIR = Path(__file__).resolve().parents[1] / "skills"


class BaseIntraFlowAgent(ABC):
    """Standard contract for IntraFlow agents grounded in skills, MCP, and workspace code."""

    agent_id: str = "base"
    name: str = "Base IntraFlow Agent"
    description: str = "Abstract base agent"
    skill_names: List[str] = []

    def load_skills(self) -> List[Dict[str, str]]:
        """Dynamically load markdown skill definitions from src/skills/."""
        if not SKILLS_DIR.is_dir():
            return []
        loaded: List[Dict[str, str]] = []
        for md_path in sorted(SKILLS_DIR.glob("*.md")):
            if self.skill_names and md_path.stem not in self.skill_names:
                continue
            text = md_path.read_text(encoding="utf-8").strip()
            first_line = text.splitlines()[0].lstrip("# ").strip() if text else md_path.stem
            loaded.append({
                "id": md_path.stem,
                "title": first_line,
                "content": text,
            })
        return loaded

    def load_mcp_knowledge(self, context: Dict[str, Any]) -> Dict[str, Any]:
        """Extract connected Client MCP and Meta OpenAPI capabilities from workspace context."""
        client_mcp = dict(context.get("client_mcp") or {})
        return {
            "client_mcp_enabled": bool(client_mcp.get("url") and client_mcp.get("secret")),
            "client_mcp_permissions": list(client_mcp.get("default_permissions") or []),
            "meta_openapi_spec": "business-messaging-api_v23.0.yaml",
            "group_automations_count": len(list(context.get("group_automations") or [])),
        }

    def build_system_prompt(self, context: Dict[str, Any]) -> str:
        """Dynamically compose the system prompt from embedded skills, MCP, and workspace rules."""
        skills = self.load_skills()
        mcp_info = self.load_mcp_knowledge(context)
        sections = [
            f"Agent: {self.name} ({self.agent_id})",
            f"Role: {self.description}",
            f"MCP & OpenAPI Knowledge: {mcp_info}",
        ]
        if skills:
            sections.append("Active System Skills:")
            for sk in skills:
                sections.append(f"--- {sk['id']} ({sk['title']}) ---\n{sk['content']}")
        return "\n\n".join(sections)

    def validate_and_guard(self, state: Dict[str, Any]) -> List[Dict[str, str]]:
        """Optional pre-execution conflict and policy guard hook."""
        return []

    @abstractmethod
    async def run(self, state: Dict[str, Any]) -> Dict[str, Any]:
        """Execute the agent against the given state and return updated state/response."""
