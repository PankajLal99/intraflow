# WhatsApp Providers & OpenWA Alternatives

IntraFlow originally started with **OpenWA** (self-hosted, unofficial WhatsApp Web gateway) and has since added **Meta's Official WhatsApp Cloud API** as its primary production channel. This document compares every viable official and unofficial alternative so you can choose the right gateway for development, SMB onboarding, and enterprise production.

---

## 1. Quick Comparison Matrix

| Provider / Gateway | Protocol | Official / ToS-Safe? | Ban Risk | Per-Message Cost | RAM / Hosting Overhead | Multi-Tenant Readiness | Best For |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **Meta WhatsApp Cloud API** *(Current Prod)* | Official Meta Graph REST API | **Yes** | Very Low (policy-based) | Meta per-template fees (service replies within 24h are free) | None (Meta-hosted) | **Excellent** (with Embedded Signup) | Production SaaS, verified businesses, templates, Flows, high volume |
| **Meta Coexistence (Cloud API + WA Business App)** | Official Meta Cloud API + App sync | **Yes** | Very Low | Same as Cloud API | None (Meta-hosted) | **Excellent** (for SMBs) | SMBs who want to keep using the WhatsApp Business mobile app AND AI automation on the same number |
| **Commercial BSPs** *(Twilio, 360dialog, Gupshup, Vonage, Infobip)* | Official Cloud API (resold) | **Yes** | Very Low | Meta fees + BSP markup / monthly fee | None | Good | Teams wanting managed onboarding/billing without becoming a Meta Tech Provider |
| **OpenBSP** | Open-source wrapper over Official Cloud API | **Yes** | Very Low | Meta fees only | Medium (self-hosted) | Good | Self-hosting an open-source BSP layer on top of Meta Cloud API |
| **Evolution API** | Dual: **Baileys (unofficial)** + **Official Cloud API** | Unofficial (Baileys) / Official (Cloud) | High (Baileys) / Very Low (Cloud) | Free (Baileys) / Meta fees (Cloud) | Low–Medium (Node.js, no Chrome) | Good | Best drop-in OpenWA replacement if you want **one API** supporting both QR-code unofficial sessions AND Meta Cloud API |
| **WAHA (WhatsApp HTTP API)** | Pluggable: **GOWS (`whatsmeow`)**, **NOWEB (Baileys)**, **WEBJS** | **No** (unofficial) | Medium–High | Free (Core) / Paid (WAHA Plus for multi-session) | **Very Low** with GOWS (~30–60 MB/session) | Paid (WAHA Plus) | Lightweight Docker gateway with clean REST + webhooks and minimal RAM |
| **OpenWA** *(Current Dev/Optional)* | Reverse-engineered WhatsApp Web | **No** (unofficial) | Medium–High | Free (self-hosted) | Medium–High | Built-in multi-session | Already wired in IntraFlow (`openwa_client.py` + `docker-compose.yml`) |
| **Baileys (`@whiskeysockets/baileys`)** | Direct WhatsApp Web WebSocket (Node.js) | **No** (unofficial) | Medium–High | Free (library) | **Very Low** (no browser) | DIY | Building your own custom ultra-lightweight Node.js gateway |
| **whatsmeow (Go library)** | Direct WhatsApp Web WebSocket (Go) | **No** (unofficial) | Medium–High | Free (library) | **Lowest** (~20–50 MB/session) | DIY | High-density custom self-hosted gateway in Go |
| **whatsapp-web.js / WPPConnect** | Headless Chromium / Puppeteer | **No** (unofficial) | High | Free | **High** (300–600 MB RAM/session) | Poor at scale | Quick scripts/prototypes only — avoid for multi-tenant SaaS |

---

## 2. Official Meta Paths (Recommended for Production)

### A. Direct Meta WhatsApp Cloud API *(IntraFlow's Primary Production Path)*
- **How it works**: IntraFlow calls `https://graph.facebook.com/{version}/{phone_number_id}/messages` directly using a Permanent System User PAT (or Embedded Signup BISU token).
- **Pros**:
  - Zero per-message BSP markup (pay Meta directly).
  - Official support for **Templates**, **Interactive Buttons & Lists**, **WhatsApp Flows v3.0**, **CTA URL buttons**, **Official QR Deep Links**, and **v23.0 Groups**.
  - Free customer-initiated service conversations (unlimited free-form replies within the 24-hour customer service window).
  - Zero risk of protocol-breaking bans.
- **Cons**:
  - Requires Meta Business Verification & App Review (Advanced Access) to onboard external clients cleanly via Embedded Signup.
  - Requires WABA payment method for business-initiated utility/marketing/auth templates.
  - Standard Cloud API numbers cannot simultaneously be used in the regular WhatsApp mobile app (unless using **Meta Coexistence**).

### B. Meta Coexistence (WhatsApp Business App + Cloud API)
- **What it is**: Meta's official feature allowing an SMB to connect their **existing WhatsApp Business mobile app number** to the Cloud API via Embedded Signup **without losing the mobile app or chat history**.
- **Why it matters for IntraFlow**: Many Indian/global SMBs (like retail shops and traders) refuse to give up their phone's WhatsApp Business app. Coexistence solves the #1 reason people used to reach for OpenWA/Baileys — legally and without ban risk!
- **What IntraFlow needs to add**: Support `smb_message_echoes` webhook events in `handler.py` (so messages typed manually by the shop owner on their phone sync into IntraFlow's inbox and pause/inform the AI agent) plus Embedded Signup Coexistence configuration.

### C. Commercial BSPs (Twilio, 360dialog, Gupshup, Vonage, Infobip)
- **When to use**: If you want to skip Meta Tech Provider setup or need unified SMS + Voice + WhatsApp under one vendor.
- **Trade-off**: Monthly per-number fees ($15–$50/number/mo) or per-message markups on top of Meta's pricing, plus vendor lock-in. Since IntraFlow already has a full native `MetaWhatsAppClient`, direct Meta Cloud API is cheaper and more capable.

### D. OpenBSP
- **What it is**: Open-source alternative to commercial BSPs built on top of Meta's official Cloud API.
- **When to use**: Only if you want a pre-built Embedded Signup / billing / multi-WABA management layer in front of IntraFlow rather than adding Embedded Signup directly into IntraFlow.

---

## 3. Unofficial OpenWA Alternatives (QR-Code / WhatsApp Web Protocol)

> **ToS Warning**: All unofficial gateways reverse-engineer WhatsApp Web. WhatsApp can ban numbers that send bulk/spam messages, connect from flagged IPs, or exhibit non-human response patterns. Never use an unofficial gateway as the primary channel for a customer's main business phone number without explicit risk acknowledgment.

### 1. Evolution API *(Best Overall OpenWA Alternative)*
- **Repo**: `EvolutionAPI/evolution-api` (Apache-2.0)
- **Why it beats OpenWA**:
  - Uses **Baileys** (no headless Chrome) for unofficial QR sessions **and** natively supports **Meta's Official Cloud API** through the same REST & webhook interface.
  - Built-in PostgreSQL + Redis + S3/MinIO media storage + RabbitMQ/SQS support.
  - Very active community, frequent updates when WhatsApp Web protocol changes.
- **When to pick**: If you want a single self-hosted gateway that lets customers start on QR-code pairing in 30 seconds and later graduate to Official Cloud API without rewriting webhook plumbing.

### 2. WAHA — WhatsApp HTTP API *(Best Lightweight Docker Alternative)*
- **Repo**: `devlikeapro/waha`
- **Why it's strong**:
  - Supports 3 interchangeable engines: **GOWS** (`whatsmeow` Go engine — lowest RAM), **NOWEB** (Baileys), and **WEBJS** (browser).
  - Clean Swagger REST API, built-in QR dashboard, HMAC webhook signing, and session persistence.
- **Caveat**: Free **WAHA Core** is limited to **1 session** (`default`). Multi-tenant multi-session requires **WAHA Plus** (paid license).

### 3. Baileys (`@whiskeysockets/baileys`) or `whatsmeow` (Go) *(Best DIY Engine)*
- **What they are**: Low-level WebSocket protocol libraries (no HTTP API, no dashboard, no webhook queue).
- **When to pick**: Only if you want to build and maintain your own proprietary WhatsApp gateway microservice with maximum memory efficiency (~20–50 MB/session on `whatsmeow`).

### 4. WPPConnect / `whatsapp-web.js` *(Not Recommended for Multi-Tenant SaaS)*
- Both run full headless Chromium/Puppeteer instances per session (300–600 MB RAM each), crash frequently under load, and break whenever WhatsApp Web changes its DOM.

---

## 4. Recommended Strategy for IntraFlow

1. **Production Default → Direct Meta WhatsApp Cloud API + Embedded Signup**:
   - IntraFlow already has a rich `MetaWhatsAppClient` (templates, Flows, interactive buttons/lists, media, groups, QR deep links, OpenAPI search).
   - Adding **Embedded Signup** + **`X-Hub-Signature-256`** verification + **Meta Coexistence (`smb_message_echoes`)** gives you 100% official, ban-free, zero-markup multi-tenant onboarding — including for SMBs who want to keep using the WhatsApp Business mobile app.
2. **Optional Unofficial / Dev / Sandbox Path → Evolution API or OpenWA**:
   - Keep **OpenWA** working for local Docker testing if already familiar, OR swap to **Evolution API** if you want actively maintained Baileys QR sessions with lower RAM and dual Cloud API support.
3. **Architecture Upgrade**:
   - Extract a clean `WhatsAppProvider` interface (`send_text`, `send_media`, `send_interactive`, `send_template`, `parse_webhook`, `verify_signature`) with adapters for `MetaCloudProvider`, `OpenWAProvider`, and (optionally) `EvolutionProvider` / `WAHAProvider` so each tenant can select their provider cleanly in `tenant.context`.
