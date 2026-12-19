# IntraFlow A-to-Z Guide: From Scratch to Onboarding End

This document covers the complete lifecycle of IntraFlow — from a blank machine with no infrastructure, through platform deployment and Meta WhatsApp configuration, all the way to a new customer signing up, connecting their WhatsApp Business number, configuring workflows/agents/MCP, and going live.

---

## Quick Lifecycle Overview

```text
[PHASE 1: INFRASTRUCTURE & PLATFORM SETUP (OPERATOR)]
  A. Clone repo & provision PostgreSQL + Redis
  B. Configure backend (.env) & frontend (.env.local)
  C. Start FastAPI backend + Next.js frontend (+ optional Docker/OpenWA/Monitoring)
  D. Bootstrap Platform Admin account (/admin/login)
  E. Configure HTTPS public endpoints (Domain + Reverse Proxy / Cloudflare Tunnel)
  F. Create Meta App, Business Portfolio, System User, and Webhook subscription

[PHASE 2: CUSTOMER ONBOARDING (TENANT)]
  G. Customer signs up (/signup) & selects a plan (/choose-plan)
  H. Customer selects a business use case (/onboarding) → seeds draft workflows
  I. Connect WhatsApp channel:
       - Path 1 (Production): Meta WhatsApp Cloud API PAT in /dashboard/settings
       - Path 2 (Dev/Unofficial): OpenWA session + QR pairing via /api/v1/whatsapp/sessions
  J. Register & approve Meta WhatsApp Templates, Flows, and Groups
  K. Connect external data sources (REST API Registry / Client MCP / IntraFlow MCP keys)
  L. Configure AI Agents, Parent Guardrails, and activate Workflows
  M. Simulate, test on real WhatsApp, verify inbox/analytics, invite team → LIVE
```

---

## PART 1: Platform Operator Setup (From Scratch to Running Platform)

### Step A — Prerequisites & Cloning

1. **System requirements**:
   - **Python 3.11+** (conda or venv)
   - **Node.js 18+** and `npm`
   - **PostgreSQL 15+**
   - **Redis 7+**
   - **Docker & Docker Compose** (optional for local UI/API dev; required for OpenWA gateway and Prometheus/Grafana/Loki monitoring)
2. **Clone the repository**:
   ```bash
   git clone https://github.com/PankajLal99/intraflow.git
   cd intraflow
   ```

---

### Step B — Environment Configuration

#### 1. Backend (`agent-orchestrator/.env`)
Copy `agent-orchestrator/.env.example` to `agent-orchestrator/.env` and configure:

| Variable | Required | Description |
| --- | --- | --- |
| `ENVIRONMENT` | Yes | `development` or `production`. (**Important:** `development` relaxes password verification and enables `/dev-login` — NEVER use in production.) |
| `DEBUG` | Yes | `true` (local) / `false` (production) |
| `PORT` | No | Default `8000` |
| `DATABASE_URL` | Yes | PostgreSQL URL, e.g. `postgresql://user:pass@localhost:5432/intraflow` |
| `REDIS_URL` | Yes | Redis URL, e.g. `redis://localhost:6379/0` |
| `JWT_SECRET` | Yes | Random 32+ char secret (`openssl rand -hex 32`) |
| `WEBHOOK_SECRET` | Yes | Random 32+ char secret for OpenWA HMAC `X-Signature` verification |
| `PLATFORM_ADMIN_EMAIL` | Recommended | Auto-creates the Platform Admin on startup if both email & password are set |
| `PLATFORM_ADMIN_PASSWORD` | Recommended | Password for the bootstrapped Platform Admin |
| `LLM_PROVIDER` | Yes | `openai`, `anthropic`, `google`, or `ollama` |
| `LLM_MODEL` | Yes | Model identifier (e.g., `gpt-4o-mini`, `openai/gpt-4.1-mini`) |
| `OPENAI_API_KEY` / `OPENROUTER_API_KEY` / `ANTHROPIC_API_KEY` / `GOOGLE_API_KEY` | At least 1 | API key for the active LLM provider |
| `META_WHATSAPP_TOKEN` | For Meta | Fallback/default Meta Permanent System User Access Token (`EAA...`) |
| `META_WHATSAPP_PHONE_NUMBER_ID` | For Meta | Default Meta Phone Number ID |
| `META_WABA_ID` | For Meta | Default WhatsApp Business Account (WABA) ID |
| `META_WHATSAPP_VERIFY_TOKEN` | For Meta | Secret string entered in Meta App Webhook verification (default: `intraflow-meta-verify`) |
| `META_WHATSAPP_API_VERSION` | No | Meta Graph API version (default `v23.0`; supports newer versions like `v26.0`+) |
| `OPENWA_API_URL` | For OpenWA | Default `http://localhost:2785/api` (or `http://openwa:2785/api` in Docker) |
| `OPENWA_API_KEY` | For OpenWA | Bearer key generated in OpenWA dashboard (if auth is enabled) |

#### 2. Frontend (`frontend/.env.local`)
Copy `frontend/.env.local.example` to `frontend/.env.local`:
```env
NEXT_PUBLIC_API_URL=http://localhost:8000
```
In production, pass `--build-arg NEXT_PUBLIC_API_URL=https://api.yourdomain.com` when building the Next.js Docker image.

---

### Step C — Running Locally vs. Full Docker Stack

#### Option 1: Local Development (No Docker)
```bash
# 1. Start PostgreSQL & Redis locally and create database `intraflow`
createdb intraflow

# 2. Start FastAPI backend
conda create -y -n intraflow python=3.11
conda activate intraflow
cd agent-orchestrator
pip install -r requirements.txt
uvicorn src.main:app --reload --port 8000

# 3. Start Next.js frontend (in another terminal)
cd frontend
npm install
npm run dev
```
- Frontend: `http://localhost:3000`
- Backend API & Swagger docs: `http://localhost:8000` / `http://localhost:8000/docs`
- Health check: `GET http://localhost:8000/health`
- Tables are auto-created on startup via `init_db()` from `agent-orchestrator/src/database/models.py`.
- Three background async workers start automatically in FastAPI lifespan (`src/main.py`):
  1. `start_worker()` — consumes inbound WhatsApp messages from Redis queue `whatsapp_messages`.
  2. `start_expiry_reminder_worker()` — checks every 30 minutes for expiring 24h WhatsApp service windows.
  3. `start_morning_stock_worker()` — polls every 60 seconds for scheduled morning stock updates.

#### Option 2: Docker Compose Stack (Includes OpenWA + Monitoring)
```bash
cp .env.example .env
# Edit .env with secrets & LLM keys
docker-compose up -d
```
Starts:
- OpenWA Gateway (`:2785`)
- Agent Orchestrator (`:8000`)
- PostgreSQL (`:5432`) & Redis (`:6379`)
- Prometheus (`:9090`), Grafana (`:3001`), Loki (`:3100`), Promtail

---

### Step D — Platform Admin Bootstrap & Console

1. Set `PLATFORM_ADMIN_EMAIL` and `PLATFORM_ADMIN_PASSWORD` in `agent-orchestrator/.env` and start the backend.
2. `ensure_platform_admin()` (`agent-orchestrator/src/auth/bootstrap.py`) creates the `platform_admins` record on startup if it does not already exist.
3. Sign in at **`/admin/login`** (`POST /api/v1/platform/login`).
4. From the Platform Admin Console (`/admin`), operators can:
   - View platform-wide overview (`/api/v1/platform/overview`): total tenants, plan distribution, status counts, workflows, conversations, messages.
   - Manage clients (`/admin/clients`, `/admin/clients/[id]`): change plan (`POST /api/v1/platform/clients/{id}/plan`), change status (`active`, `suspended`, `cancelled`), inspect agent configuration.
   - **Impersonate any tenant workspace** (`POST /api/v1/platform/clients/{id}/enter`): issues a 2-hour tenant JWT with `impersonated_by` claim and displays an amber banner in the dashboard with a "Back to parent console" exit button.
   - Triage customer feature requests logged by AI Chat (`GET /api/v1/platform/feature-requests`, `PATCH /api/v1/platform/feature-requests/{tenant_id}/{request_id}`).

---

### Step E — Public HTTPS & Production Networking

Meta WhatsApp Cloud API **requires valid HTTPS** for webhooks and legal URLs:
1. Expose the Next.js frontend at `https://yourdomain.com` (e.g., `https://intraflow.in`).
2. Expose the FastAPI backend at `https://api.yourdomain.com` (e.g., `https://api.intraflow.in`).
3. Ensure these public routes are reachable without auth:
   - `GET /health` — health check
   - `GET /webhook/meta` & `POST /webhook/meta` — Meta WhatsApp webhook
   - `POST /webhook/` — OpenWA webhook (if using OpenWA)
   - `GET /privacy-policy`, `GET /terms`, `GET /data-policy`, `GET /security` — required by Meta App Dashboard & App Review
4. Optional MCP endpoints (if deploying MCP servers):
   - IntraFlow MCP: `https://mcp.yourdomain.com/mcp`
   - Client MCPs (e.g., Inventory Manager MCP): `https://inventory-mcp.yourdomain.com/mcp`

---

### Step F — Meta Developer App & Webhook Setup (Operator One-Time Setup)

1. Go to [Meta for Developers](https://developers.facebook.com/) → **Create App** → choose **Business** app type → link to your **Meta Business Portfolio**.
2. Add the **WhatsApp** product to the app.
3. In **App Settings → Basic**:
   - Set **Privacy Policy URL**: `https://yourdomain.com/privacy-policy`
   - Set **Terms of Service URL**: `https://yourdomain.com/terms`
   - Set **User Data Deletion URL**: `https://yourdomain.com/data-policy`
   - Record **App ID** and **App Secret**.
4. In **WhatsApp → Configuration → Webhook**:
   - **Callback URL**: `https://api.yourdomain.com/webhook/meta`
   - **Verify Token**: exact value of `META_WHATSAPP_VERIFY_TOKEN` from `.env`
   - Click **Verify and Save** (Meta sends `GET /webhook/meta?hub.mode=subscribe&hub.verify_token=...&hub.challenge=...`).
   - Subscribe to webhook fields: at minimum **`messages`** (see [META_FACEBOOK_PERMISSIONS.md](./META_FACEBOOK_PERMISSIONS.md) for all recommended fields).
5. Create a **System User** in Meta Business Settings and generate a **Permanent Access Token** (detailed in [META_FACEBOOK_PERMISSIONS.md](./META_FACEBOOK_PERMISSIONS.md)).
6. Switch the Meta App from **Development** to **Live** mode once Business Verification and App Review are complete so real customer phone numbers can message your WABA numbers.

---

## PART 2: Customer Onboarding (From Signup to Live WhatsApp Automation)

### Step G — Account Signup & Plan Selection

1. **Signup (`/signup` → `POST /api/v1/auth/signup`)**:
   - Customer enters **Company Name**, **Email**, **Password** (min 8 chars, strength checked in UI), and selects a **Plan** (`starter`, `professional`, or `enterprise`).
   - Backend creates a `Tenant` (with unique slug) and an `OWNER` `TenantUser`, returns a 24-hour JWT (`access_token`), and stores `token`, `user`, and `tenant` in `localStorage`.
2. **Plan Gate (`/choose-plan` → `POST /api/v1/auth/plan`)**:
   - If a tenant's plan is missing or `free`, `nextWorkspacePath()` (`frontend/src/lib/workspace.ts`) automatically redirects to `/choose-plan`.
   - Current plan definitions (`agent-orchestrator/src/billing/plans.py`):

| Plan ID | Stored DB Enum | Label | Max Workflows | Max Messages / Month | Listed UI Price |
| --- | --- | --- | --- | --- | --- |
| `starter` | `starter` | Starter | 2 | 5,000 | $49/month |
| `professional` | `business` | Professional | Unlimited | 50,000 | $199/month |
| `enterprise` | `enterprise` | Enterprise | Unlimited | Unlimited | Custom |

   > **Note**: Payment collection (Stripe checkout/webhooks) is not yet enforced; choosing a plan immediately unlocks the workspace.

---

### Step H — Business Use-Case Onboarding (`/onboarding`)

1. Once a paid plan is selected, if `tenant.context.use_case` is empty, the user is redirected to **`/onboarding`**.
2. The UI fetches `GET /api/v1/use-cases/` and presents 4 built-in packs (`agent-orchestrator/src/context/use_cases.py`):
   - **Mobile shop** (`mobile_shop`)
   - **Software support** (`software_support`)
   - **Doctor appointments** (`doctor_appointments`)
   - **Feedback** (`feedback`)
3. Submitting calls `POST /api/v1/use-cases/apply` with `{ use_case, add_samples: true }`:
   - Writes business description, tone, steer, allowed/blocked topics into `tenant.context`.
   - Copies the pack's sample workflows into the `workflows` table as **`DRAFT`** (respecting `tenant.max_workflows`). Nothing auto-replies on WhatsApp until a workflow is explicitly set to **`ACTIVE`**.
   - Redirects to `/dashboard/workflows` (if drafts were added) or `/dashboard`.

---

### Step I — Connecting WhatsApp

Choose **Path 1 (Meta WhatsApp Cloud API)** for production or **Path 2 (OpenWA)** for local/unofficial testing.

#### Path 1: Meta WhatsApp Cloud API (Recommended for Production)
1. **In Meta Business Manager**:
   - Ensure the customer's phone number is added to a **WhatsApp Business Account (WABA)**, verified via SMS/voice OTP, has an approved Display Name, and has a valid payment method / prepaid balance attached to the WABA.
   - Assign the WABA (with Full Control) and the IntraFlow Meta App to your **Admin System User**, and generate a **Permanent Access Token (PAT)** with `whatsapp_business_messaging` and `whatsapp_business_management` permissions.
   - Ensure the WABA is subscribed to the IntraFlow Meta App (`POST /{waba_id}/subscribed_apps`) so inbound messages are forwarded to `https://api.yourdomain.com/webhook/meta`.
2. **In IntraFlow (`/dashboard/settings` → Meta WhatsApp Cloud API card → `POST /api/v1/settings/meta-token`)**:
   - Paste the `EAA...` Permanent Access Token (or use the optional 24h User Token + App ID + App Secret exchange form for a 60-day token).
   - Provide `phone_number_id`, `waba_id`, and `business_id` (via API payload or workspace context).
   - IntraFlow validates the token against Meta Graph (`GET /debug_token` / `GET /me`) and fetches phone health (`GET /{phone_number_id}`), showing:
     - Token validity & expiry (`Permanent System User PAT` vs expiring date)
     - Verified display name, phone number, `account_mode` (`LIVE` vs `SANDBOX`), `quality_rating`, and `health_status.can_send_message`.
   - Credentials are saved in `tenant.context` (`meta_access_token`, `meta_phone_number_id`, `meta_waba_id`, `meta_business_id`).

#### Path 2: OpenWA Gateway (Unofficial / Dev & Testing)
1. Start OpenWA via `docker-compose up -d openwa` (runs on port `2785`).
2. Create a session via `POST /api/v1/whatsapp/sessions` with `{ session_id, phone_number }`.
3. Pair the WhatsApp phone by scanning the QR code from the OpenWA dashboard (`http://localhost:2785`) or via `OpenWAClient.get_qr_code(session_id)`.
4. Configure OpenWA's webhook to point to `http://agent-orchestrator:8000/webhook/` with the matching `WEBHOOK_SECRET` (`X-Signature` HMAC).
5. Check connection status via `GET /api/v1/whatsapp/sessions/{session_id}/status`.

---

### Step J — Templates, WhatsApp Flows & Groups

1. **Message Templates (`/dashboard/templates` → `/api/v1/whatsapp/templates`)**:
   - Required by Meta to initiate outbound conversations or reply **outside the 24-hour customer service window**.
   - List WABA templates (`GET /api/v1/whatsapp/templates`), submit new ones (`POST /api/v1/whatsapp/templates`), or auto-generate from use case (`POST /api/v1/whatsapp/templates/auto-from-usecase`).
   - Categories: `UTILITY`, `MARKETING`, `AUTHENTICATION`. Templates must reach `APPROVED` status in Meta WABA before live sending.
   - Follow the built-in skill (`agent-orchestrator/src/skills/template-first-replies.md`) for Contact Card templates with **Call Me** and **Locate Me** buttons.
2. **WhatsApp Flows v3.0 (`/api/v1/whatsapp/flows`)**:
   - Create structured in-WhatsApp forms (`POST /api/v1/whatsapp/flows`), upload `flow.json` assets, and send interactive Flow messages (`POST /api/v1/whatsapp/flows/send`).
3. **WhatsApp Groups (`/dashboard/groups` → `/api/v1/whatsapp/groups`)**:
   - Create and manage workspace group rules, sync with Meta Cloud API v23.0 Groups (`POST /api/v1/whatsapp/groups/{rule_id}/sync-meta`), generate invite links or official `wa.me/message/...` QR deep links (`create_qr_deep_link`), and dispatch group notifications (`POST /api/v1/whatsapp/groups/dispatch`).

---

### Step K — Connecting External Data Sources & MCP

1. **External REST API Registry (`/api/v1/apis`)**:
   - Register customer-specific `GET`/`POST` endpoints (`name`, `url`, `method`, `api_key`, `description`).
   - Test connectivity directly via `POST /api/v1/apis/{api_id}/test`.
   - Use these APIs inside workflows or specialist agents (or via `POST /api/v1/whatsapp/agent-setup`).
2. **Client MCP Server (Wrapping an External ERP / Inventory / CRM)**:
   - Configure the workspace's Client MCP URL and shared HS256 secret in `tenant.context`.
   - At runtime, `client_mcp_service.py` mints short-lived (<= 300s) HS256 context JWTs carrying verified sender phone, `tenant_id`, `chat_type`, customer IDs, and explicit `permissions` (plus SHA-256 argument hashes for write confirmations).
3. **IntraFlow MCP API Keys (`/dashboard/settings` → `POST /api/v1/settings/mcp-keys`)**:
   - Mint 365-day workspace-scoped JWT keys (`jti`-revocable) so the customer can connect ChatGPT, Gemini, Claude, or Cursor to `https://mcp.intraflow.in/mcp?token=<KEY>` to manage their IntraFlow workspace via AI tools.

---

### Step L — Configuring Agents, Guardrails & Activating Workflows

1. **AI Agents (`/dashboard/agents` → `/api/v1/agents`)**:
   - Review and customize the built-in specialists (`product_search`, `order_management`, `customer_support`) and LangGraph routing.
2. **Parent Agent Guardrails (`/dashboard/settings` → `PUT /api/v1/settings/`)**:
   - Choose `parent_guard_mode`:
     - `fast_hybrid` (default): fast heuristic checks + selective LLM moderation.
     - `strict_inline_llm`: inline LLM check on every inbound message (higher latency/cost, strictest safety).
     - `monitor_only`: logs/flags violations without blocking replies.
   - Configure `builder_model`, `allowed_topics`, `blocked_topics`, `auto_reply_enabled`, `auto_morning_stock_enabled`, and `allowed_auto_events`.
3. **Visual Workflow Builder (`/dashboard/workflows` & `/dashboard/workflows/builder`)**:
   - Open a draft workflow or create one visually (or via `/dashboard/ai` AI Chat command bar).
   - Switch status from `DRAFT` → **`ACTIVE`** and mark a default workflow if desired.

---

### Step M — Testing, Verification & Go-Live Checklist

1. **Simulate Without Sending Real WhatsApp Messages**:
   - `POST /api/v1/whatsapp/simulate` with `{ "message": "Hi, do you have laptops?", "send_via_openwa": false }`.
   - Verify parent guard decision, workflow execution path, and generated reply.
2. **Live End-to-End WhatsApp Test**:
   - Send a real WhatsApp message from a personal phone to the connected business number.
   - Confirm:
     - Webhook receives `POST /webhook/meta` (HTTP 200, `queued >= 1`).
     - Redis worker processes the message and sends the reply back via `MetaWhatsAppClient`.
     - Conversation & message appear in `/dashboard/conversations`.
     - Metrics & token usage update in `/dashboard/analytics`.
     - Any blocked/suspicious messages appear in the Flagged Conversations monitor (`/api/v1/analytics/flagged`).
3. **Invite Team Members (`/dashboard/team` → `/api/v1/team`)**:
   - Add `admin` or `member` teammates to manage the live inbox and workflows.

---

## PART 3: Reverse Trace (Onboarding End Back to Scratch)

Use this checklist when debugging why a live WhatsApp reply isn't working — trace backward from the end state to the root cause:

1. **Customer didn't receive reply on WhatsApp**
   - Check `/dashboard/conversations` & backend logs for outbound Meta/OpenWA HTTP errors.
   - Check 24-hour customer service window (outside 24h requires an `APPROVED` template).
   - Check `/dashboard/settings` → Meta token status (`is_valid`, `health_status.can_send_message`, WABA payment method).
2. **Message arrived in webhook, but no AI reply was generated**
   - Check `auto_reply_enabled` in `/dashboard/settings`.
   - Check if at least one workflow is `ACTIVE` (drafts never reply).
   - Check Parent Guard flagged conversations (`/api/v1/analytics/flagged`) and `blocked_topics`.
   - Check LLM API key & quota (`OPENAI_API_KEY` / `OPENROUTER_API_KEY`).
   - Check Redis connectivity and that `start_worker()` is running.
3. **Webhook never received the inbound WhatsApp message**
   - Check Meta App Dashboard → WhatsApp → Configuration → Webhook URL (`https://api.yourdomain.com/webhook/meta`) and `messages` subscription.
   - Check that the WABA is subscribed to the Meta App (`subscribed_apps`).
   - Check Meta App mode is **Live** (in Development mode, only registered test numbers work).
   - Check public HTTPS / Cloudflare Tunnel / Nginx routing to port `8000` (or `8005` in prod).
4. **Customer cannot access dashboard**
   - Check `tenant.status == active`, `tenant.plan != free` (`/choose-plan`), and `tenant.context.use_case` is set (`/onboarding`).
5. **Backend/Frontend won't start**
   - Verify PostgreSQL (`DATABASE_URL`), Redis (`REDIS_URL`), `JWT_SECRET`, and `NEXT_PUBLIC_API_URL`.
