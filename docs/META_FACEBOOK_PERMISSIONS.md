# Meta / Facebook Permissions, Tokens, Webhooks & App Review Guide

This document is the complete reference for every **Facebook / Meta permission**, **token type**, **Graph API call**, **webhook subscription**, and **App Review / Tech Provider requirement** used by (or needed for) IntraFlow's WhatsApp Business integration.

---

## 1. Facebook / Meta Permissions Matrix

### Core Permissions (Required Today for All IntraFlow Workspaces)

| Permission Scope | Access Level Needed (Production) | Why IntraFlow Needs It | Endpoints Using It |
| --- | --- | --- | --- |
| `whatsapp_business_messaging` | **Advanced Access** (for multi-tenant / external businesses) or Standard (own business only) | Send text, template, interactive buttons/lists, CTA URLs, WhatsApp Flows, media (images/PDFs), and group messages; upload media. | `POST /{phone_number_id}/messages`, `POST /{phone_number_id}/media`, `POST /{phone_number_id}/groups`, `GET /{phone_number_id}/groups`, `POST /{phone_number_id}/message_qrdls` |
| `whatsapp_business_management` | **Advanced Access** (for multi-tenant / external businesses) or Standard (own business only) | Read phone number health/status, list & submit message templates, list & create WhatsApp Flows, upload Flow JSON assets, manage WABA webhook subscriptions (`subscribed_apps`), manage group invite links. | `GET /{phone_number_id}`, `GET/POST /{waba_id}/message_templates`, `GET/POST /{waba_id}/flows`, `POST /{flow_id}/assets`, `POST /{waba_id}/subscribed_apps`, `GET/POST/DELETE /{group_id}` |

### Partner / Multi-Tenant / Embedded Signup Permissions (Needed for Self-Serve SaaS Onboarding)

| Permission Scope | Needed Today? | Needed for Self-Serve Embedded Signup? | Purpose |
| --- | --- | --- | --- |
| `business_management` | Optional (needed if querying Business Portfolio assets or managing System Users via API) | **Yes** (if reading shared WABAs / Business Portfolio details during Embedded Signup) | Read/manage Business Manager assets, WABA ownership, and credit lines. |
| `public_profile` | Default | Default | Standard Facebook Login baseline scope when launching Embedded Signup (`FB.login`). |
| `whatsapp_business_manage_events` | No | Optional | Required only if sending WhatsApp Conversions API (CAPI) / marketing ad events back to Meta. |
| `catalog_management` | No | Optional | Required only if enabling native WhatsApp Commerce Product Catalogs (MPM / SPM catalog messages). |

> **Important Rule on Standard vs. Advanced Access**:
> - **Standard Access** only works for WhatsApp Business Accounts owned by the **same Meta Business Portfolio** (or test users/admins of the Meta App).
> - **Advanced Access** (granted via **Meta App Review**) is mandatory to onboard external customer businesses on your SaaS platform (`intraflow.in`) via **Embedded Signup** as a **Meta Tech Provider**.
> - **Workaround currently used in IntraFlow**: Customers share/assign their WABA with IntraFlow's Partner Business Portfolio (or generate a System User PAT in their own Business Manager) and paste the System User PAT into `/dashboard/settings`.

---

## 2. Meta Access Token Types Compared

| Token Type | Lifespan | Supported in IntraFlow Today? | Where / How | Recommendation |
| --- | --- | --- | --- | --- |
| **Temporary Graph API / Test Token** | **24 hours** | Works, but expires daily | Meta App Dashboard → WhatsApp → API Setup | **Dev testing only.** Never use in production. |
| **Long-Lived User Token (`fb_exchange_token`)** | **60 days** | **Yes** (`POST /api/v1/settings/meta-token` with `app_id` + `app_secret`) | Exchanges a 24h User Token via `GET /oauth/access_token?grant_type=fb_exchange_token` | Acceptable fallback, but requires re-rotation every 60 days. |
| **Permanent System User PAT (Admin System User)** | **Never expires** (`expires_at == 0`) | **Yes (Primary today)** (`POST /api/v1/settings/meta-token`) | Generated in Meta Business Settings → System Users; verified via `GET /debug_token` | **Recommended for current IntraFlow architecture.** |
| **Embedded Signup BISU Token (OAuth `code` exchange)** | **Never expires** (scoped per onboarded client WABA) | **Not yet implemented** | Facebook JS SDK (`FB.login` with `config_id`) → backend exchanges `code` via `GET /oauth/access_token` | **Target architecture for 1-click self-serve SaaS onboarding.** |

---

## 3. Exact Meta Graph API Operations Used in IntraFlow

Every Graph API call currently implemented in `agent-orchestrator/src/services/meta_whatsapp_client.py` and `agent-orchestrator/src/api/settings_routes.py` (default `META_WHATSAPP_API_VERSION=v23.0`):

| IntraFlow Method / Route | HTTP & Graph API Path | Required Permission |
| --- | --- | --- |
| `MetaWhatsAppClient.send_text_message` | `POST /{ver}/{phone_number_id}/messages` | `whatsapp_business_messaging` |
| `MetaWhatsAppClient.send_template_message` | `POST /{ver}/{phone_number_id}/messages` | `whatsapp_business_messaging` |
| `MetaWhatsAppClient.send_cta_url_message` | `POST /{ver}/{phone_number_id}/messages` | `whatsapp_business_messaging` |
| `MetaWhatsAppClient.send_interactive_menu` | `POST /{ver}/{phone_number_id}/messages` | `whatsapp_business_messaging` |
| `MetaWhatsAppClient.send_media_message` | `POST /{ver}/{phone_number_id}/messages` | `whatsapp_business_messaging` |
| `MetaWhatsAppClient.send_flow_message` | `POST /{ver}/{phone_number_id}/messages` | `whatsapp_business_messaging` |
| `MetaWhatsAppClient.send_group_message` | `POST /{ver}/{phone_number_id}/messages` (`recipient_type: group`) | `whatsapp_business_messaging` |
| `MetaWhatsAppClient.upload_media` | `POST /{ver}/{phone_number_id}/media` | `whatsapp_business_messaging` |
| `MetaWhatsAppClient.create_qr_deep_link` | `POST /{ver}/{phone_number_id}/message_qrdls` | `whatsapp_business_messaging` |
| `MetaWhatsAppClient.list_templates` | `GET /{ver}/{waba_id}/message_templates` | `whatsapp_business_management` |
| `MetaWhatsAppClient.create_template` | `POST /{ver}/{waba_id}/message_templates` | `whatsapp_business_management` |
| `MetaWhatsAppClient.list_flows` | `GET /{ver}/{waba_id}/flows` | `whatsapp_business_management` |
| `MetaWhatsAppClient.create_flow` | `POST /{ver}/{waba_id}/flows` + `POST /{ver}/{flow_id}/assets` | `whatsapp_business_management` |
| `MetaWhatsAppClient.create_group` / `list_groups` | `POST/GET /{ver}/{phone_number_id}/groups` | `whatsapp_business_messaging` + `whatsapp_business_management` |
| `MetaWhatsAppClient.get_group_invite_link` / `delete_group` | `GET/POST/DELETE /{ver}/{group_id}` | `whatsapp_business_management` |
| `MetaWhatsAppClient.call_graph_api` | Dynamic `{method} /{ver}/{path}` (backed by `business-messaging-api_v23.0.yaml`) | Depends on endpoint |
| `settings_routes._inspect_meta_token_payload` | `GET /{ver}/debug_token`, `GET /{ver}/me`, `GET /{ver}/{phone_number_id}` | `whatsapp_business_management` |
| `settings_routes.save_meta_whatsapp_token` | `GET /{ver}/oauth/access_token` (`fb_exchange_token`), `GET /{ver}/me` | App ID + App Secret (for exchange) |

---

## 4. How to Generate a Permanent System User PAT (Step-by-Step)

1. Open **Meta Business Settings → Users → System Users**:
   `https://business.facebook.com/latest/settings/system_users`
2. Click **Add** → create a System User with role **Admin** (e.g. `IntraFlow Bot`).
3. Click **Assign Assets**:
   - Under **Apps**: select your IntraFlow Meta App → enable **Manage App (Full Control)**.
   - Under **WhatsApp Accounts**: select the target WABA → enable **Full Control**.
4. Click **Generate New Token**:
   - Select your IntraFlow Meta App.
   - Set **Token Expiration** to **Never**.
   - Check permissions:
     - `whatsapp_business_messaging`
     - `whatsapp_business_management`
     - (Optional) `business_management`
5. Copy the generated `EAA...` token.
6. In IntraFlow, go to **`/dashboard/settings`** → **Meta WhatsApp Cloud API — Permanent Access Token (PAT)** → paste the token and click **Verify & Save Meta PAT**.
7. Confirm the badge shows **`Active · Permanent System User PAT`** and the phone number shows **`LIVE`** + **`Messaging AVAILABLE`**.

---

## 5. Meta Webhook Fields: What IntraFlow Handles vs. Ignores

Webhook URL: `https://api.<yourdomain>/webhook/meta`
Handler: `agent-orchestrator/src/webhooks/handler.py`

| Webhook Field / Payload Type | Handled Today? | Details |
| --- | --- | --- |
| `GET /webhook/meta` (`hub.mode=subscribe`, `hub.verify_token`, `hub.challenge`) | **Yes** | Verifies against `settings.META_WHATSAPP_VERIFY_TOKEN`. |
| `X-Hub-Signature-256` HMAC verification on `POST /webhook/meta` | **No (Gap)** | Currently NOT validated on `POST /webhook/meta`. Should be verified using `META_APP_SECRET` before processing. |
| `messages` → `type: "text"` | **Yes** | Queued to Redis with `provider: "meta"`, `phone_number_id`, `from`, `from_name`, `body`. |
| `messages` → `type: "interactive"` (`button_reply`, `list_reply`) | **Yes** | Extracts `title` or `id` as `body`. |
| `messages` → `type: "button"` (template quick-reply) | **Yes** | Extracts `button.text` as `body`. |
| `messages` → `type: "interactive"` (`nfm_reply` — WhatsApp Flow submission) | **No (Gap)** | Currently ignored (empty `body`). |
| `messages` → `image` / `document` / `audio` / `video` / `location` / `contacts` / `reaction` | **No (Gap)** | Currently ignored (outbound media upload/send works, inbound media download/parsing does not). |
| `statuses` (`sent`, `delivered`, `read`, `failed` receipts) | **No (Gap)** | Not stored; delivery/read ticks and Meta error codes (e.g. `131047` 24h window expired, `131026` undeliverable) are not surfaced in UI. |
| `message_template_status_update` | **No (Gap)** | Template approval/rejection notifications are not ingested; templates are polled live via `GET /{waba_id}/message_templates`. |
| `account_alerts`, `account_update`, `phone_number_quality_update` | **No (Gap)** | Account bans, quality drops (Green → Yellow → Red), or messaging tier upgrades are not alerted automatically. |
| `smb_message_echoes` / `smb_app_state_sync` (Meta Coexistence) | **No (Gap)** | Required if enabling WhatsApp Business App + Cloud API Coexistence. |

---

## 6. Meta App Review, Business Verification & Compliance Checklist

Before onboarding external customers at scale (or becoming a Meta Tech Provider):

| Requirement | Current Status in IntraFlow | Where / Notes |
| --- | --- | --- |
| **Privacy Policy URL** | **Have** | `https://intraflow.in/privacy-policy` (`frontend/src/app/privacy-policy/page.tsx`) |
| **Terms of Service URL** | **Have** | `https://intraflow.in/terms` (`frontend/src/app/terms/page.tsx`) |
| **Data Deletion Instructions URL** | **Have** | `https://intraflow.in/data-policy` (`frontend/src/app/data-policy/page.tsx`) |
| **Automated Data Deletion Callback Endpoint (`POST`)** | **Don't have** | Meta supports either a static instructions URL (we have `/data-policy`) OR a signed `POST` callback returning `{ url, confirmation_code }`. |
| **HTTPS Webhook Endpoint** | **Have** | `https://api.intraflow.in/webhook/meta` |
| **Webhook Signature Verification (`X-Hub-Signature-256`)** | **Don't have** | Strongly recommended by Meta Security Review; requires storing `META_APP_SECRET` in `settings.py`. |
| **Meta Business Verification** | **External (Meta Business Manager)** | Must submit company incorporation docs, domain verification, and phone/email verification in Meta Business Security Center. |
| **Meta App Review (Advanced Access)** | **External (Meta App Dashboard)** | Required for `whatsapp_business_messaging`, `whatsapp_business_management`, and `business_management` with screencast demos showing how IntraFlow uses each permission. |
| **Meta Tech Provider Onboarding & Embedded Signup** | **Don't have (Code + Meta Portal)** | Needed to offer a "Connect with Facebook / WhatsApp" 1-click button during `/onboarding` so customers don't have to manually create System Users or paste `EAA...` tokens. |
| **WABA Display Name & Payment Method** | **Per-Customer in Meta** | Every customer WABA must have an approved Display Name and an active payment method / prepaid balance in WhatsApp Manager to send paid utility/marketing/auth templates. |
