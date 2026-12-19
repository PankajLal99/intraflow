# IntraFlow Capabilities Audit: What We Have vs. What We Don't Have

This is an honest, codebase-verified inventory of what is **currently built and working** in IntraFlow versus what is **missing, partially implemented, or needs hardening** before scaling self-serve multi-tenant SaaS onboarding.

---

## 1. Authentication, Multi-Tenancy & Billing

### What We Have
- **Tenant & User Signup/Login**: `POST /api/v1/auth/signup`, `POST /api/v1/auth/login` with bcrypt password hashing and HS256 JWTs (`agent-orchestrator/src/api/auth_routes.py`).
- **Multi-Tenant Data Isolation**: Every core table (`tenants`, `tenant_users`, `whatsapp_sessions`, `workflows`, `conversations`, `messages`, `agent_interactions`, `usage_records`, `feature_requests`, `ai_command_sessions`) is scoped by `tenant_id` UUID (`agent-orchestrator/src/database/models.py`).
- **Role-Based Tenant Users**: `owner`, `admin`, `member` roles with team management (`/api/v1/team`, `/dashboard/team`).
- **Plan Tiers & Quotas**: `starter` (2 workflows, 5k msgs/mo), `professional` (`business` enum: unlimited workflows, 50k msgs/mo), `enterprise` (unlimited) in `agent-orchestrator/src/billing/plans.py`.
- **Platform Admin Console**: Separate `platform_admins` table, `/admin/login`, client list/detail, plan & status toggles, 2-hour tenant impersonation with UI banner, and feature-request triage (`agent-orchestrator/src/api/platform_routes.py`).

### What We Don't Have (Gaps)
- **No Real Payment / Billing Integration**: `stripe_customer_id` exists on `Tenant`, but there is no Stripe/Razorpay Checkout, Billing Portal, invoice webhooks, or automatic trial expiration. Picking a plan on `/choose-plan` unlocks the workspace without payment.
- **No Email Verification or Password Reset Flow**: No "Forgot password", email OTP/magic link, or SMTP verification emails (even though `.env.example` lists optional SMTP variables).
- **No Monthly Quota Enforcement Hard-Stop**: `max_messages_per_month` is stored on `Tenant` and `UsageRecord` exists, but outbound/inbound billing quota enforcement and overage notifications are not fully wired across all paths.
- **Dev Auth Bypass Caution**: When `ENVIRONMENT=development`, `auth_routes.py` and `platform_routes.py` skip password verification on `/login` and expose `/dev-login`. Production deployments **must** enforce `ENVIRONMENT=production`.

---

## 2. Onboarding Experience

### What We Have
- **Guided 2-Step Post-Signup Flow**: `/signup` → `/choose-plan` (if `free`/unset) → `/onboarding` (if `use_case` unset) → `/dashboard/workflows`.
- **4 Use-Case Starter Packs**: `mobile_shop`, `software_support`, `doctor_appointments`, `feedback` (`agent-orchestrator/src/context/use_cases.py`), each seeding business context, tone, allowed/blocked topics, and draft workflows.
- **Safe Default**: Sample workflows are created as `DRAFT` so nothing replies on WhatsApp until the user explicitly activates a workflow.
- **In-App Meta PAT Setup & Health Check**: `/dashboard/settings` inspects token validity, expiry, scopes, and phone health via Meta Graph API.

### What We Don't Have (Gaps)
- **No WhatsApp Connection Step Inside `/onboarding`**: Connecting Meta Cloud API or OpenWA is currently buried in `/dashboard/settings` (or API-only for OpenWA sessions) rather than being Step 3 of `/onboarding`.
- **No 1-Click Meta Embedded Signup ("Connect with Facebook")**: Customers currently have to manually create a Meta System User PAT and paste `EAA...` plus IDs. There is no Facebook JS SDK Embedded Signup wizard or automatic WABA/phone discovery & `subscribed_apps` registration.
- **No In-App OpenWA QR Pairing UI**: `OpenWAClient.get_qr_code()` exists on the backend, but there is no dedicated dashboard screen to create an OpenWA session and render a live scannable QR code.
- **No Guided Onboarding Progress Checklist**: No persistent checklist widget on `/dashboard` tracking: Plan → Use Case → WhatsApp Connected → Template Approved → Workflow Activated → First Test Message.

---

## 3. WhatsApp Channels (Meta Cloud API & OpenWA)

### What We Have
- **Meta Cloud API Outbound (`meta_whatsapp_client.py`)**:
  - Text messages (individual & v23.0 groups)
  - Template messages (with body parameters)
  - Interactive Reply Buttons (<= 3 options) & List Messages (> 3 options)
  - Interactive CTA URL messages (e.g., "Locate Me")
  - Media upload (`/{pnid}/media`) & image/document sending
  - WhatsApp Flows v3.0 (list, create, upload `flow.json`, send interactive flow)
  - WhatsApp Groups v23.0 (create, list, invite link, delete, send group message)
  - Official `wa.me/message/...` QR deep links (`message_qrdls`)
  - Dynamic Graph API caller (`call_graph_api`) backed by embedded `business-messaging-api_v23.0.yaml` OpenAPI spec (`GET /api/v1/whatsapp/meta-openapi/search`)
- **Meta Cloud API Inbound (`webhooks/handler.py`)**:
  - Webhook challenge verification (`GET /webhook/meta`)
  - Inbound text, interactive button/list replies, and template quick-reply buttons (`POST /webhook/meta`)
- **OpenWA Integration (`openwa_client.py`, `webhooks/handler.py`, `docker-compose.yml`)**:
  - HMAC `X-Signature` webhook verification
  - Send text, buttons, list messages; start/status/QR/logout session methods
- **Message Simulation**: `POST /api/v1/whatsapp/simulate` for testing without hitting live WhatsApp.
- **Background Automations**: 24-hour expiring conversation reminder worker + 10 AM morning stock update worker.

### What We Don't Have (Gaps & Bugs to Fix)
- **Missing Meta Webhook HMAC Verification (`X-Hub-Signature-256`)**: `POST /webhook/meta` accepts unsigned JSON payloads without validating Meta's `X-Hub-Signature-256` header against `META_APP_SECRET`. **(Security P0)**
- **Global Env Mutation in Multi-Tenant Meta Token Save**: In `agent-orchestrator/src/api/settings_routes.py` (`save_meta_whatsapp_token`), `sync_env=True` overwrites process-wide `settings.META_WHATSAPP_TOKEN`, `META_WHATSAPP_PHONE_NUMBER_ID`, and `META_WABA_ID` in memory, and hardcodes partner business IDs (`597024933500161`, `1107340255573609`) and a `tenant.slug == "manish-traders"` `.env` file write. **(Multi-tenant isolation P0)**
- **Missing Inbound Media & Rich Message Handling**: `POST /webhook/meta` skips inbound `image`, `document`, `audio` (voice notes), `video`, `location`, `contacts`, `reaction`, and WhatsApp Flows `nfm_reply` payloads.
- **Missing Delivery/Read Status Tracking (`statuses`)**: Meta delivery receipts (`sent`, `delivered`, `read`, `failed` + error codes) are not persisted or displayed in `/dashboard/conversations`.
- **Missing Meta Template Status Webhooks**: `message_template_status_update` is not processed.
- **No Meta Coexistence Support**: No `smb_message_echoes` webhook handling for businesses wanting to keep the WhatsApp Business mobile app alongside Cloud API.
- **No Provider Abstraction Layer**: Switching between Meta Cloud API, OpenWA, WAHA, or Evolution API is currently hardcoded via `if provider == "meta"` branches in `queue_service.py` rather than a pluggable provider interface.

---

## 4. AI Agents, Workflows, MCP & Observability

### What We Have
- **Consolidated FastAPI Orchestrator**: Webhook, auth, workflows, queue worker, and agents in one service (`agent-orchestrator/`).
- **Multi-Provider LLM Client**: Supports OpenAI, OpenRouter, Anthropic Claude, Google Gemini, and Ollama.
- **Parent Agent Guardrails**: 3 configurable modes (`fast_hybrid`, `strict_inline_llm`, `monitor_only`), allowed/blocked topics, auto-reply toggle, and Flagged Conversations monitor (`/api/v1/analytics/flagged`).
- **Specialist Agents & LangGraph Routing**: `product_search`, `order_management`, `customer_support`, `scope_guard`, `intraflow_langgraph.py`.
- **Visual Workflow Builder + AI Chat Command Bar**: `/dashboard/workflows/builder` (`GraphView.tsx`) and `/dashboard/ai` (with persistent `ai_command_sessions` & `ai_command_messages`).
- **External Data Integrations**:
  - Customer REST API Registry (`/api/v1/apis`) with live test endpoint
  - Client MCP Connector (`client_mcp_service.py`) with short-lived HS256 identity JWTs & SHA-256 write-confirmation hashes
  - IntraFlow MCP API Keys (`/api/v1/settings/mcp-keys`) with 365-day revocable `jti` tokens for ChatGPT/Gemini/Claude/Cursor
- **Observability**: Prometheus `/metrics` endpoint + Docker Compose configs for Prometheus, Grafana, Loki, and Promtail.

### What We Don't Have (Gaps)
- **No Automated Database Migration Runner (Alembic)**: Tables are created with `Base.metadata.create_all` in `init_db()`; schema changes on existing production PostgreSQL databases require manual `ALTER TABLE` SQL.
- **No Human Agent Live-Handoff / Pause-Bot-Per-Chat SLA**: While `auto_reply_enabled` exists at the workspace level and conversations can be viewed in `/dashboard/conversations`, there is no full ticket assignment / SLA / per-conversation human takeover queue with push/email alerts.
- **No Automated CI/CD or Full End-to-End Integration Test Suite**: Unit tests exist under `agent-orchestrator/tests/`, but full webhook-to-Meta-to-UI E2E tests are not automated yet.
- **CORS Hardening**: `agent-orchestrator/src/main.py` currently sets `allow_origins=["*"]` instead of reading `CORS_ORIGINS` from settings.

---

## 5. Prioritized Roadmap to Close Gaps

| Priority | Item | Impact |
| --- | --- | --- |
| **P0 (Security & Isolation)** | Add `X-Hub-Signature-256` verification to `POST /webhook/meta` using `META_APP_SECRET`. | Prevents spoofed Meta webhook payloads; required for Meta App Security Review. |
| **P0 (Security & Isolation)** | Remove global `settings.META_*` mutation & hardcoded tenant slugs/IDs from `settings_routes.py`; restrict `CORS_ORIGINS` from env. | Ensures strict multi-tenant isolation for all onboarded businesses. |
| **P1 (Onboarding)** | Implement Meta **Embedded Signup** (`FB.login` + OAuth `code` exchange + auto `subscribed_apps`) as Step 3 of `/onboarding`. | Turns a manual 20-minute System User setup into a 2-minute 1-click customer onboarding flow. |
| **P1 (Messaging Parity)** | Parse Meta `statuses` (delivery/read/failed), inbound media/location, and WhatsApp Flows `nfm_reply` in `handler.py`. | Unlocks real inbox delivery ticks, voice/image handling, and interactive Flow form responses. |
| **P1 (Database)** | Adopt Alembic migrations for PostgreSQL schema evolution. | Eliminates risky manual SQL migrations in production. |
| **P2 (Revenue)** | Integrate Stripe / Razorpay Checkout + webhooks + monthly message quota enforcement. | Enables self-serve paid SaaS subscriptions. |
| **P2 (Channel Flexibility)** | Introduce a clean `WhatsAppProvider` interface supporting Meta Cloud API, Meta Coexistence, WAHA/Evolution API, and OpenWA. | Makes swapping or adding WhatsApp gateways trivial per tenant. |
