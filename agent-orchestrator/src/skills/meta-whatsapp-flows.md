# Skill: Meta WhatsApp Flows (v3.0)

Use WhatsApp Flows when collecting structured multi-field customer input (e.g., product selection, cart checkout, order ID, booking form) natively inside WhatsApp.

## Key API Endpoints (Meta Graph API)
- List Flows: `GET /v21.0/{waba_id}/flows`
- Create Flow: `POST /v21.0/{waba_id}/flows` with `{"name": "<flow_name>", "categories": ["OTHER"]}`
- Upload Flow JSON: `POST /v21.0/{flow_id}/assets` (multipart `file=flow.json`, `asset_type=FLOW_JSON`)
- Send Flow Message: `POST /v21.0/{phone_number_id}/messages` with `type: "interactive"`, `interactive.type: "flow"`, `flow_message_version: "3"`.

## Minimal Flow JSON v3.0
```json
{
  "version": "3.0",
  "screens": [
    {
      "id": "WELCOME",
      "title": "Quick Request",
      "terminal": true,
      "layout": {
        "type": "SingleColumnLayout",
        "children": [
          {"type": "TextInput", "name": "query", "label": "What are you looking for?", "required": true},
          {"type": "Footer", "label": "Submit", "on-click-action": {"name": "complete", "payload": {"query": "${form.query}"}}}
        ]
      }
    }
  ]
}
```
