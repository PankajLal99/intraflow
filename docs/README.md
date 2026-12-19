# IntraFlow Documentation

Welcome to the living documentation for **IntraFlow** — a multi-tenant WhatsApp Business AI automation platform built with **FastAPI**, **Next.js**, **LangChain / LangGraph**, **PostgreSQL**, **Redis**, **MCP (Model Context Protocol)**, and dual WhatsApp channel support (**Meta WhatsApp Cloud API** + **OpenWA**).

---

## Documentation Index

| Document | Purpose |
| --- | --- |
| [ONBOARDING_A_TO_Z.md](./ONBOARDING_A_TO_Z.md) | Complete A-to-Z guide: from zero infrastructure to production deployment, Meta App setup, customer signup, WhatsApp connection, workflow/agent configuration, and go-live verification. |
| [META_FACEBOOK_PERMISSIONS.md](./META_FACEBOOK_PERMISSIONS.md) | Every Facebook / Meta permission, OAuth scope, token type (24h vs 60-day vs Permanent System User PAT vs Embedded Signup), Graph API endpoint mapping, webhook fields, and App Review checklist. |
| [CAPABILITIES_AND_GAPS.md](./CAPABILITIES_AND_GAPS.md) | Honest codebase-verified audit of **what IntraFlow currently has** vs. **what is missing or incomplete**, plus a prioritized remediation roadmap. |
| [WHATSAPP_PROVIDERS_AND_OPENWA_ALTERNATIVES.md](./WHATSAPP_PROVIDERS_AND_OPENWA_ALTERNATIVES.md) | Deep comparison of OpenWA alternatives (Evolution API, WAHA, Baileys, whatsmeow, WPPConnect), Meta WhatsApp Cloud API, Meta Coexistence, OpenBSP, and commercial BSPs. |
| [ORIGIN.md](./ORIGIN.md) | Historical record of how IntraFlow started and which architectural choices stuck. |
| [../README.md](../README.md) | Repository overview and quick-start commands. |

> **Note on `docs/archive/`**: Files inside [`docs/archive/`](./archive/) are historical research and planning snapshots from earlier milestones. Use the documents in the table above as the current source of truth.

---

## Current System Architecture

```text
WhatsApp User
   │
   ├──► Meta WhatsApp Cloud API (Official, Production)
   │       └─► POST /webhook/meta  (GET /webhook/meta for challenge)
   │
   └──► OpenWA Gateway (Unofficial WhatsApp Web, Optional / Dev)
           └─► POST /webhook/      (HMAC X-Signature verified)
   │
   ▼
FastAPI Consolidated Backend (agent-orchestrator/, port 8000)
   ├── Auth & Multi-Tenant JWT (/api/v1/auth, /api/v1/platform)
   ├── Redis Queue + Async Workers (inbound messages, expiry reminders, morning stock)
   ├── Parent Agent Guardrails (fast_hybrid | strict_inline_llm | monitor_only)
   ├── Workflow Runner + LangGraph Orchestrator + Specialist Agents
   ├── External Integrations:
   │     ├─ Customer REST API Registry (/api/v1/apis)
   │     ├─ Client MCP Connector (short-lived HS256 context JWTs)
   │     └─ IntraFlow MCP API Keys (365-day workspace-scoped tokens)
   └── Outbound Reply Dispatcher (MetaWhatsAppClient | OpenWAClient)
   │
   ├──► PostgreSQL (tenants, users, sessions, workflows, conversations, messages, analytics)
   └──► Redis (message queue & caching)

Next.js Web App (frontend/, port 3000)
   ├── Public & Legal: /, /privacy-policy, /terms, /data-policy, /security
   ├── Customer Onboarding: /signup → /choose-plan → /onboarding → /dashboard
   ├── Customer Dashboard: /dashboard/{ai,workflows,groups,templates,agents,conversations,analytics,team,settings}
   └── Platform Admin Console: /admin/login → /admin (clients, plans, status, impersonation, feature requests)
```

---

## Key Codebase Locations

| Component | Path |
| --- | --- |
| FastAPI Entrypoint | `agent-orchestrator/src/main.py` |
| Settings & Env Config | `agent-orchestrator/src/config/settings.py` |
| Database Models | `agent-orchestrator/src/database/models.py` |
| Webhook Handler (OpenWA + Meta) | `agent-orchestrator/src/webhooks/handler.py` |
| Meta Cloud API Client | `agent-orchestrator/src/services/meta_whatsapp_client.py` |
| OpenWA Client | `agent-orchestrator/src/services/openwa_client.py` |
| Queue & Message Processing | `agent-orchestrator/src/services/queue_service.py` |
| WhatsApp Routes (Sessions, Templates, Flows, Groups) | `agent-orchestrator/src/api/whatsapp_routes.py` |
| Workspace Settings & Meta PAT Setup | `agent-orchestrator/src/api/settings_routes.py` |
| Auth & Plan Selection | `agent-orchestrator/src/api/auth_routes.py`, `agent-orchestrator/src/billing/plans.py` |
| Use-Case Onboarding Packs | `agent-orchestrator/src/api/use_case_routes.py`, `agent-orchestrator/src/context/use_cases.py` |
| Platform Admin Console API | `agent-orchestrator/src/api/platform_routes.py` |
| Client MCP Connector | `agent-orchestrator/src/services/client_mcp_service.py` |
| Embedded Meta OpenAPI Spec (`v23.0`) | `agent-orchestrator/src/skills/meta_openapi/business-messaging-api_v23.0.yaml` |
| Frontend Onboarding & Dashboard | `frontend/src/app/` |
