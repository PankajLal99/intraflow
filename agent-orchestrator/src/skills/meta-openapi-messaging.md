# Skill: Meta OpenAPI Business Messaging (`meta/openapi`)

IntraFlow embeds Meta's official `business-messaging-api_v23.0.yaml` OpenAPI specification (the latest official YAML published in `github.com/meta/openapi`).
Runtime Graph API requests use `META_WHATSAPP_API_VERSION` (default `v23.0`; set `META_WHATSAPP_API_VERSION=v26.0` or `v27.0` in `.env` when targeting newer Graph API releases).

## How Agents Use It
1. Query `GET /api/v1/whatsapp/meta-openapi/search?q=<topic>` (or `search_meta_openapi` MCP tool) to discover exact Meta Graph API paths, HTTP methods, and required parameters.
2. Never guess Meta Graph API paths or payload keys—verify against the indexed OpenAPI spec first.
3. Combine with `META_WHATSAPP_TOKEN`, `META_WHATSAPP_PHONE_NUMBER_ID`, `META_WABA_ID`, and `META_WHATSAPP_API_VERSION` from workspace/environment settings.
