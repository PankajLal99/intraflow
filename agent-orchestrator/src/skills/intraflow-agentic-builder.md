# Skill: IntraFlow On-the-Fly Agentic Workflow Builder

Use this skill to synthesize executable IntraFlow workflows dynamically from a user goal, workspace context, and connected Client MCP tools.

## Node Types
- `trigger`: Entry point (`{"label": "Incoming WhatsApp"}`).
- `condition`: Branches (`edges[0]` = yes, `edges[1]` = no). Set `condition_mode`: `"keywords"`, `"regex"`, or `"ai_prompt"`.
- `mcp_tool`: Calls a tool on the workspace's connected `client_mcp` (`{"label": "...", "tool_name": "search_products"}`).
- `api`: Calls a tenant-configured REST API (`{"label": "...", "api_url": "..."}`).
- `agent`: Runs AI reasoning (`agent_type`: `"general" | "product_search" | "order_management" | "customer_support" | "lead_qualification"`).
- `message` / `menu`: Sends a reply; set `"wait_for_reply": true` and `"options": [...]` to pause and wait for the customer's next reply.
- `action`: Deterministic actions (`"lookup_order"`, `"save_lead"`, `"notify_master"`, `"handoff"`).
- `template`: Sends a Meta WhatsApp template (`"template_name": "..."`, `"template_params": [...]`).
