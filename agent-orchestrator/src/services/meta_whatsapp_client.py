"""Meta WhatsApp Cloud API client for sending WhatsApp messages."""

import logging
from typing import Any, Dict, Optional
import httpx

from src.config.settings import settings

logger = logging.getLogger(__name__)


class MetaWhatsAppClient:
    """Client for Meta's official WhatsApp Cloud API."""

    def __init__(
        self,
        access_token: Optional[str] = None,
        phone_number_id: Optional[str] = None,
        api_version: Optional[str] = None,
        waba_id: Optional[str] = None,
    ):
        self.access_token = access_token or settings.META_WHATSAPP_TOKEN
        self.phone_number_id = phone_number_id or settings.META_WHATSAPP_PHONE_NUMBER_ID
        self.waba_id = waba_id or settings.META_WABA_ID
        self.api_version = api_version or settings.META_WHATSAPP_API_VERSION

    @classmethod
    def from_business(cls, business: Optional[Dict[str, Any]] = None) -> "MetaWhatsAppClient":
        ctx = business or {}
        return cls(
            access_token=str(ctx.get("meta_access_token") or "").strip() or None,
            phone_number_id=str(ctx.get("meta_phone_number_id") or "").strip() or None,
            waba_id=str(ctx.get("meta_waba_id") or "").strip() or None,
        )

    async def send_text_message(
        self,
        to: str,
        text: str,
        phone_number_id: Optional[str] = None,
        recipient_type: str = "individual",
    ) -> Dict[str, Any]:
        """Send a WhatsApp text message via Meta Cloud API (supports individual or v23.0 group)."""
        token = self.access_token
        pnid = phone_number_id or self.phone_number_id
        if not token or not pnid:
            raise RuntimeError(
                "Set META_WHATSAPP_TOKEN and META_WHATSAPP_PHONE_NUMBER_ID in agent-orchestrator/.env."
            )

        clean_to = to.replace("@c.us", "")
        resolved_type = "group" if (recipient_type == "group" or clean_to.endswith("@g.us")) else "individual"
        url = f"https://graph.facebook.com/{self.api_version}/{pnid}/messages"
        payload = {
            "messaging_product": "whatsapp",
            "recipient_type": resolved_type,
            "to": clean_to,
            "type": "text",
            "text": {"preview_url": False, "body": text},
        }
        headers = {
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json",
        }
        async with httpx.AsyncClient(timeout=20.0) as client:
            response = await client.post(url, json=payload, headers=headers)
            response.raise_for_status()
            result = response.json()
            logger.info("Meta Cloud API message sent to %s", to)
            return result

    async def send_template_message(
        self,
        to: str,
        template_name: str,
        language_code: str = "en_US",
        body_params: Optional[list[str]] = None,
        phone_number_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Send a Meta WhatsApp template message."""
        token = self.access_token
        pnid = phone_number_id or self.phone_number_id
        if not token or not pnid:
            raise RuntimeError(
                "Set META_WHATSAPP_TOKEN and META_WHATSAPP_PHONE_NUMBER_ID in agent-orchestrator/.env."
            )

        url = f"https://graph.facebook.com/{self.api_version}/{pnid}/messages"
        template_obj: Dict[str, Any] = {
            "name": template_name,
            "language": {"code": language_code},
        }
        if body_params:
            template_obj["components"] = [
                {
                    "type": "body",
                    "parameters": [{"type": "text", "text": str(p)} for p in body_params],
                }
            ]
        payload = {
            "messaging_product": "whatsapp",
            "to": to.replace("@c.us", ""),
            "type": "template",
            "template": template_obj,
        }
        headers = {
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json",
        }
        async with httpx.AsyncClient(timeout=20.0) as client:
            response = await client.post(url, json=payload, headers=headers)
            response.raise_for_status()
            result = response.json()
            logger.info("Meta template '%s' sent to %s", template_name, to)
            return result

    async def list_templates(self, waba_id: Optional[str] = None) -> list[Dict[str, Any]]:
        """Fetch approved message templates from Meta WABA, or return [] if unavailable."""
        token = self.access_token
        account_id = waba_id or self.waba_id or settings.META_WABA_ID
        if not token or not account_id:
            return []
        url = f"https://graph.facebook.com/{self.api_version}/{account_id}/message_templates"
        headers = {"Authorization": f"Bearer {token}"}
        async with httpx.AsyncClient(timeout=15.0) as client:
            response = await client.get(url, headers=headers, params={"limit": 50})
            response.raise_for_status()
            return response.json().get("data") or []

    async def create_template(
        self,
        name: str,
        body_text: str,
        category: str = "UTILITY",
        language: str = "en_US",
        header_text: str = "",
        footer_text: str = "",
        waba_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Submit a new WhatsApp message template to Meta WABA."""
        token = self.access_token
        account_id = waba_id or self.waba_id or settings.META_WABA_ID
        if not token or not account_id:
            raise RuntimeError("Set META_WHATSAPP_TOKEN and META_WABA_ID in agent-orchestrator/.env.")

        components: list[Dict[str, Any]] = []
        if header_text.strip():
            components.append({"type": "HEADER", "format": "TEXT", "text": header_text.strip()})
        components.append({"type": "BODY", "text": body_text.strip()})
        if footer_text.strip():
            components.append({"type": "FOOTER", "text": footer_text.strip()})

        url = f"https://graph.facebook.com/{self.api_version}/{account_id}/message_templates"
        payload = {
            "name": name,
            "category": category.upper(),
            "language": language,
            "components": components,
        }
        headers = {
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json",
        }
        async with httpx.AsyncClient(timeout=20.0) as client:
            response = await client.post(url, json=payload, headers=headers)
            response.raise_for_status()
            return response.json()

    async def send_cta_url_message(
        self,
        to: str,
        body_text: str,
        cta_label: str,
        cta_url: str,
        header_text: str = "",
        footer_text: str = "",
        phone_number_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Send a WhatsApp interactive CTA URL message (e.g. Locate Me button)."""
        token = self.access_token
        pnid = phone_number_id or self.phone_number_id
        if not token or not pnid:
            raise RuntimeError("Set META_WHATSAPP_TOKEN and META_WHATSAPP_PHONE_NUMBER_ID in agent-orchestrator/.env.")

        interactive: Dict[str, Any] = {
            "type": "cta_url",
            "body": {"text": body_text[:1024]},
            "action": {
                "name": "cta_url",
                "parameters": {
                    "display_text": cta_label[:20],
                    "url": cta_url,
                },
            },
        }
        if header_text.strip():
            interactive["header"] = {"type": "text", "text": header_text[:60]}
        if footer_text.strip():
            interactive["footer"] = {"text": footer_text[:60]}

        url = f"https://graph.facebook.com/{self.api_version}/{pnid}/messages"
        payload = {
            "messaging_product": "whatsapp",
            "recipient_type": "individual",
            "to": to.replace("@c.us", ""),
            "type": "interactive",
            "interactive": interactive,
        }
        headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}
        async with httpx.AsyncClient(timeout=20.0) as client:
            response = await client.post(url, json=payload, headers=headers)
            response.raise_for_status()
            return response.json()

    async def call_graph_api(
        self,
        method: str,
        path: str,
        params: Optional[Dict[str, Any]] = None,
        json_body: Optional[Dict[str, Any]] = None,
        phone_number_id: Optional[str] = None,
        waba_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Execute any Meta WhatsApp Cloud / Graph API operation dynamically."""
        token = self.access_token
        pnid = phone_number_id or self.phone_number_id
        resolved_waba = waba_id or self.waba_id or settings.META_WABA_ID
        if not token:
            raise RuntimeError("Set META_WHATSAPP_TOKEN in agent-orchestrator/.env.")

        clean_path = (path or "").strip().lstrip("/")
        if clean_path.startswith("http://") or clean_path.startswith("https://") or ".." in clean_path:
            raise ValueError("Only relative Meta Graph API paths are allowed.")
        for placeholder in ("{Version}", "{version}", "{api_version}"):
            clean_path = clean_path.replace(f"{placeholder}/", "").replace(placeholder, "")
        clean_path = clean_path.lstrip("/")

        if any(k in clean_path for k in ("{Phone-Number-ID}", "{phone_number_id}")):
            if not pnid:
                raise RuntimeError("META_WHATSAPP_PHONE_NUMBER_ID is required for this endpoint.")
            clean_path = clean_path.replace("{Phone-Number-ID}", pnid).replace("{phone_number_id}", pnid)
        if any(k in clean_path for k in ("{WABA-ID}", "{waba_id}", "{whatsapp_business_account_id}")):
            if not resolved_waba:
                raise RuntimeError("META_WABA_ID is required for this endpoint.")
            clean_path = (
                clean_path.replace("{WABA-ID}", resolved_waba)
                .replace("{waba_id}", resolved_waba)
                .replace("{whatsapp_business_account_id}", resolved_waba)
            )

        http_method = (method or "GET").upper()
        if http_method not in {"GET", "POST", "PUT", "PATCH", "DELETE"}:
            raise ValueError(f"Unsupported HTTP method: {http_method}")

        url = f"https://graph.facebook.com/{self.api_version}/{clean_path}"
        headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}
        async with httpx.AsyncClient(timeout=25.0) as client:
            response = await client.request(
                http_method,
                url,
                params=params or None,
                json=json_body if http_method in {"POST", "PUT", "PATCH"} else None,
                headers=headers,
            )
            response.raise_for_status()
            return response.json() if response.content else {"ok": True}

    async def upload_media(
        self,
        payload: bytes,
        filename: str,
        content_type: str,
        phone_number_id: Optional[str] = None,
    ) -> str:
        """Upload an image, PDF, or document to Meta WhatsApp Cloud API and return its media_id."""
        token = self.access_token
        pnid = phone_number_id or self.phone_number_id
        if not token or not pnid:
            raise RuntimeError("Set META_WHATSAPP_TOKEN and META_WHATSAPP_PHONE_NUMBER_ID in agent-orchestrator/.env.")

        url = f"https://graph.facebook.com/{self.api_version}/{pnid}/media"
        headers = {"Authorization": f"Bearer {token}"}
        files = {"file": (filename or "file", payload, content_type or "application/octet-stream")}
        data = {"messaging_product": "whatsapp"}
        async with httpx.AsyncClient(timeout=30.0) as client:
            response = await client.post(url, headers=headers, data=data, files=files)
            response.raise_for_status()
            media_id = response.json().get("id")
            if not media_id:
                raise RuntimeError("Meta media upload did not return an id.")
            return str(media_id)

    async def send_media_message(
        self,
        to: str,
        media_id: str,
        media_type: str = "document",
        filename: str = "",
        caption: str = "",
        phone_number_id: Optional[str] = None,
        recipient_type: str = "individual",
    ) -> Dict[str, Any]:
        """Send an uploaded image or document via Meta WhatsApp Cloud API (individual or group)."""
        token = self.access_token
        pnid = phone_number_id or self.phone_number_id
        if not token or not pnid:
            raise RuntimeError("Set META_WHATSAPP_TOKEN and META_WHATSAPP_PHONE_NUMBER_ID in agent-orchestrator/.env.")

        kind = "image" if media_type == "image" else "document"
        media_obj: Dict[str, Any] = {"id": media_id}
        if caption.strip():
            media_obj["caption"] = caption.strip()[:1024]
        if kind == "document" and filename:
            media_obj["filename"] = filename

        clean_to = to.replace("@c.us", "")
        resolved_type = "group" if (recipient_type == "group" or clean_to.endswith("@g.us")) else "individual"
        url = f"https://graph.facebook.com/{self.api_version}/{pnid}/messages"
        payload = {
            "messaging_product": "whatsapp",
            "recipient_type": resolved_type,
            "to": clean_to,
            "type": kind,
            kind: media_obj,
        }
        headers = {
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json",
        }
        async with httpx.AsyncClient(timeout=20.0) as client:
            response = await client.post(url, json=payload, headers=headers)
            response.raise_for_status()
            result = response.json()
            logger.info("Meta Cloud API %s sent to %s", kind, to)
            return result

    async def send_interactive_menu(
        self,
        to: str,
        body_text: str,
        options: list[str],
        button_label: str = "View options",
        phone_number_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Send WhatsApp interactive reply buttons (<=3) or list message (>3) via Meta Cloud API."""
        token = self.access_token
        pnid = phone_number_id or self.phone_number_id
        if not token or not pnid:
            raise RuntimeError("Set META_WHATSAPP_TOKEN and META_WHATSAPP_PHONE_NUMBER_ID in agent-orchestrator/.env.")

        cleaned = [str(opt).strip() for opt in options if str(opt).strip()][:10]
        if not cleaned:
            return await self.send_text_message(to=to, text=body_text, phone_number_id=pnid)

        if len(cleaned) <= 3:
            interactive: Dict[str, Any] = {
                "type": "button",
                "body": {"text": body_text},
                "action": {
                    "buttons": [
                        {
                            "type": "reply",
                            "reply": {"id": f"opt_{idx + 1}", "title": opt[:20]},
                        }
                        for idx, opt in enumerate(cleaned)
                    ]
                },
            }
        else:
            interactive = {
                "type": "list",
                "body": {"text": body_text},
                "action": {
                    "button": button_label[:20],
                    "sections": [
                        {
                            "title": "Available Options",
                            "rows": [
                                {"id": f"opt_{idx + 1}", "title": opt[:24]}
                                for idx, opt in enumerate(cleaned)
                            ],
                        }
                    ],
                },
            }

        url = f"https://graph.facebook.com/{self.api_version}/{pnid}/messages"
        payload = {
            "messaging_product": "whatsapp",
            "recipient_type": "individual",
            "to": to.replace("@c.us", ""),
            "type": "interactive",
            "interactive": interactive,
        }
        headers = {
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json",
        }
        async with httpx.AsyncClient(timeout=20.0) as client:
            response = await client.post(url, json=payload, headers=headers)
            response.raise_for_status()
            result = response.json()
            logger.info("Meta interactive menu sent to %s", to)
            return result

    async def list_flows(self, waba_id: Optional[str] = None) -> list[Dict[str, Any]]:
        """List WhatsApp Flows configured in Meta WABA."""
        token = self.access_token
        account_id = waba_id or self.waba_id or settings.META_WABA_ID
        if not token or not account_id:
            return []
        url = f"https://graph.facebook.com/{self.api_version}/{account_id}/flows"
        headers = {"Authorization": f"Bearer {token}"}
        async with httpx.AsyncClient(timeout=15.0) as client:
            response = await client.get(url, headers=headers)
            response.raise_for_status()
            return response.json().get("data") or []

    async def create_flow(
        self,
        name: str,
        categories: Optional[list[str]] = None,
        flow_json: Optional[Dict[str, Any]] = None,
        waba_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Create a WhatsApp Flow in Meta WABA and optionally upload its flow.json asset."""
        import json as _json

        token = self.access_token
        account_id = waba_id or self.waba_id or settings.META_WABA_ID
        if not token or not account_id:
            raise RuntimeError("Set META_WHATSAPP_TOKEN and META_WABA_ID in agent-orchestrator/.env.")

        url = f"https://graph.facebook.com/{self.api_version}/{account_id}/flows"
        headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}
        payload = {
            "name": name,
            "categories": categories or ["OTHER"],
        }
        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.post(url, json=payload, headers=headers)
            resp.raise_for_status()
            created = resp.json()
            flow_id = created.get("id")
            if flow_id and flow_json:
                asset_url = f"https://graph.facebook.com/{self.api_version}/{flow_id}/assets"
                files = {"file": ("flow.json", _json.dumps(flow_json).encode("utf-8"), "application/json")}
                data = {"name": "flow.json", "asset_type": "FLOW_JSON"}
                asset_resp = await client.post(
                    asset_url,
                    headers={"Authorization": f"Bearer {token}"},
                    data=data,
                    files=files,
                )
                asset_resp.raise_for_status()
                created["asset_upload"] = asset_resp.json()
            return created

    async def send_flow_message(
        self,
        to: str,
        flow_id: str,
        body_text: str,
        header_text: str = "Quick Form",
        cta_text: str = "Open",
        screen: str = "WELCOME",
        flow_token: str = "intraflow-flow",
        phone_number_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Send an interactive WhatsApp Flow message via Meta Cloud API."""
        token = self.access_token
        pnid = phone_number_id or self.phone_number_id
        if not token or not pnid:
            raise RuntimeError("Set META_WHATSAPP_TOKEN and META_WHATSAPP_PHONE_NUMBER_ID in agent-orchestrator/.env.")

        url = f"https://graph.facebook.com/{self.api_version}/{pnid}/messages"
        payload = {
            "messaging_product": "whatsapp",
            "recipient_type": "individual",
            "to": to.replace("@c.us", ""),
            "type": "interactive",
            "interactive": {
                "type": "flow",
                "header": {"type": "text", "text": header_text[:60]},
                "body": {"text": body_text[:1024]},
                "action": {
                    "name": "flow",
                    "parameters": {
                        "flow_message_version": "3",
                        "flow_token": flow_token,
                        "flow_id": flow_id,
                        "flow_cta": cta_text[:20],
                        "flow_action": "navigate",
                        "flow_action_payload": {"screen": screen},
                    },
                },
            },
        }
        headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}
        async with httpx.AsyncClient(timeout=20.0) as client:
            response = await client.post(url, json=payload, headers=headers)
            response.raise_for_status()
            return response.json()

    async def call_graph_api(
        self,
        method: str,
        path: str,
        params: Optional[Dict[str, Any]] = None,
        json_body: Optional[Dict[str, Any]] = None,
        phone_number_id: Optional[str] = None,
        waba_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Execute any Meta WhatsApp Cloud / Graph API operation dynamically."""
        token = self.access_token
        pnid = phone_number_id or self.phone_number_id
        resolved_waba = waba_id or self.waba_id or settings.META_WABA_ID
        if not token:
            raise RuntimeError("Set META_WHATSAPP_TOKEN in agent-orchestrator/.env.")

        clean_path = (path or "").strip().lstrip("/")
        if clean_path.startswith("http://") or clean_path.startswith("https://") or ".." in clean_path:
            raise ValueError("Only relative Meta Graph API paths are allowed.")
        for placeholder in ("{Version}", "{version}", "{api_version}"):
            clean_path = clean_path.replace(f"{placeholder}/", "").replace(placeholder, "")
        clean_path = clean_path.lstrip("/")

        if any(k in clean_path for k in ("{Phone-Number-ID}", "{phone_number_id}")):
            if not pnid:
                raise RuntimeError("META_WHATSAPP_PHONE_NUMBER_ID is required for this endpoint.")
            clean_path = clean_path.replace("{Phone-Number-ID}", pnid).replace("{phone_number_id}", pnid)
        if any(k in clean_path for k in ("{WABA-ID}", "{waba_id}", "{whatsapp_business_account_id}")):
            if not resolved_waba:
                raise RuntimeError("META_WABA_ID is required for this endpoint.")
            clean_path = (
                clean_path.replace("{WABA-ID}", resolved_waba)
                .replace("{waba_id}", resolved_waba)
                .replace("{whatsapp_business_account_id}", resolved_waba)
            )

        http_method = (method or "GET").upper()
        if http_method not in {"GET", "POST", "PUT", "PATCH", "DELETE"}:
            raise ValueError(f"Unsupported HTTP method: {http_method}")

        url = f"https://graph.facebook.com/{self.api_version}/{clean_path}"
        headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}
        async with httpx.AsyncClient(timeout=25.0) as client:
            response = await client.request(
                http_method,
                url,
                params=params or None,
                json=json_body if http_method in {"POST", "PUT", "PATCH"} else None,
                headers=headers,
            )
            response.raise_for_status()
            return response.json() if response.content else {"ok": True}

    async def send_cta_url_message(
        self,
        to: str,
        body_text: str,
        cta_label: str,
        cta_url: str,
        header_text: str = "",
        footer_text: str = "",
        phone_number_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Send a WhatsApp interactive CTA URL message (e.g. Locate Me button)."""
        token = self.access_token
        pnid = phone_number_id or self.phone_number_id
        if not token or not pnid:
            raise RuntimeError("Set META_WHATSAPP_TOKEN and META_WHATSAPP_PHONE_NUMBER_ID in agent-orchestrator/.env.")

        interactive: Dict[str, Any] = {
            "type": "cta_url",
            "body": {"text": body_text[:1024]},
            "action": {
                "name": "cta_url",
                "parameters": {
                    "display_text": cta_label[:20],
                    "url": cta_url,
                },
            },
        }
        if header_text.strip():
            interactive["header"] = {"type": "text", "text": header_text[:60]}
        if footer_text.strip():
            interactive["footer"] = {"text": footer_text[:60]}

        url = f"https://graph.facebook.com/{self.api_version}/{pnid}/messages"
        payload = {
            "messaging_product": "whatsapp",
            "recipient_type": "individual",
            "to": to.replace("@c.us", ""),
            "type": "interactive",
            "interactive": interactive,
        }
        headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}
        async with httpx.AsyncClient(timeout=20.0) as client:
            response = await client.post(url, json=payload, headers=headers)
            response.raise_for_status()
            return response.json()

    async def call_graph_api(
        self,
        method: str,
        path: str,
        params: Optional[Dict[str, Any]] = None,
        json_body: Optional[Dict[str, Any]] = None,
        phone_number_id: Optional[str] = None,
        waba_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Execute any Meta WhatsApp Cloud / Graph API operation dynamically."""
        token = self.access_token
        pnid = phone_number_id or self.phone_number_id
        resolved_waba = waba_id or self.waba_id or settings.META_WABA_ID
        if not token:
            raise RuntimeError("Set META_WHATSAPP_TOKEN in agent-orchestrator/.env.")

        clean_path = (path or "").strip().lstrip("/")
        if clean_path.startswith("http://") or clean_path.startswith("https://") or ".." in clean_path:
            raise ValueError("Only relative Meta Graph API paths are allowed.")
        for placeholder in ("{Version}", "{version}", "{api_version}"):
            clean_path = clean_path.replace(f"{placeholder}/", "").replace(placeholder, "")
        clean_path = clean_path.lstrip("/")

        if any(k in clean_path for k in ("{Phone-Number-ID}", "{phone_number_id}")):
            if not pnid:
                raise RuntimeError("META_WHATSAPP_PHONE_NUMBER_ID is required for this endpoint.")
            clean_path = clean_path.replace("{Phone-Number-ID}", pnid).replace("{phone_number_id}", pnid)
        if any(k in clean_path for k in ("{WABA-ID}", "{waba_id}", "{whatsapp_business_account_id}")):
            if not resolved_waba:
                raise RuntimeError("META_WABA_ID is required for this endpoint.")
            clean_path = (
                clean_path.replace("{WABA-ID}", resolved_waba)
                .replace("{waba_id}", resolved_waba)
                .replace("{whatsapp_business_account_id}", resolved_waba)
            )

        http_method = (method or "GET").upper()
        if http_method not in {"GET", "POST", "PUT", "PATCH", "DELETE"}:
            raise ValueError(f"Unsupported HTTP method: {http_method}")

        url = f"https://graph.facebook.com/{self.api_version}/{clean_path}"
        headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}
        async with httpx.AsyncClient(timeout=25.0) as client:
            response = await client.request(
                http_method,
                url,
                params=params or None,
                json=json_body if http_method in {"POST", "PUT", "PATCH"} else None,
                headers=headers,
            )
            response.raise_for_status()
            return response.json() if response.content else {"ok": True}


    async def create_group(
        self,
        subject: str,
        description: str = "",
        join_approval_mode: str = "auto_approve",
        phone_number_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Create a WhatsApp group via Meta Cloud API and return group info (including id & invite_link)."""
        token = self.access_token
        pnid = phone_number_id or self.phone_number_id
        if not token or not pnid:
            raise RuntimeError("Set META_WHATSAPP_TOKEN and META_WHATSAPP_PHONE_NUMBER_ID in agent-orchestrator/.env.")

        url = f"https://graph.facebook.com/{self.api_version}/{pnid}/groups"
        payload: Dict[str, Any] = {
            "messaging_product": "whatsapp",
            "subject": subject.strip()[:128],
            "join_approval_mode": join_approval_mode,
        }
        if description.strip():
            payload["description"] = description.strip()[:2048]
        headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}
        async with httpx.AsyncClient(timeout=20.0) as client:
            response = await client.post(url, json=payload, headers=headers)
            response.raise_for_status()
            return response.json()

    async def call_graph_api(
        self,
        method: str,
        path: str,
        params: Optional[Dict[str, Any]] = None,
        json_body: Optional[Dict[str, Any]] = None,
        phone_number_id: Optional[str] = None,
        waba_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Execute any Meta WhatsApp Cloud / Graph API operation dynamically."""
        token = self.access_token
        pnid = phone_number_id or self.phone_number_id
        resolved_waba = waba_id or self.waba_id or settings.META_WABA_ID
        if not token:
            raise RuntimeError("Set META_WHATSAPP_TOKEN in agent-orchestrator/.env.")

        clean_path = (path or "").strip().lstrip("/")
        if clean_path.startswith("http://") or clean_path.startswith("https://") or ".." in clean_path:
            raise ValueError("Only relative Meta Graph API paths are allowed.")
        for placeholder in ("{Version}", "{version}", "{api_version}"):
            clean_path = clean_path.replace(f"{placeholder}/", "").replace(placeholder, "")
        clean_path = clean_path.lstrip("/")

        if any(k in clean_path for k in ("{Phone-Number-ID}", "{phone_number_id}")):
            if not pnid:
                raise RuntimeError("META_WHATSAPP_PHONE_NUMBER_ID is required for this endpoint.")
            clean_path = clean_path.replace("{Phone-Number-ID}", pnid).replace("{phone_number_id}", pnid)
        if any(k in clean_path for k in ("{WABA-ID}", "{waba_id}", "{whatsapp_business_account_id}")):
            if not resolved_waba:
                raise RuntimeError("META_WABA_ID is required for this endpoint.")
            clean_path = (
                clean_path.replace("{WABA-ID}", resolved_waba)
                .replace("{waba_id}", resolved_waba)
                .replace("{whatsapp_business_account_id}", resolved_waba)
            )

        http_method = (method or "GET").upper()
        if http_method not in {"GET", "POST", "PUT", "PATCH", "DELETE"}:
            raise ValueError(f"Unsupported HTTP method: {http_method}")

        url = f"https://graph.facebook.com/{self.api_version}/{clean_path}"
        headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}
        async with httpx.AsyncClient(timeout=25.0) as client:
            response = await client.request(
                http_method,
                url,
                params=params or None,
                json=json_body if http_method in {"POST", "PUT", "PATCH"} else None,
                headers=headers,
            )
            response.raise_for_status()
            return response.json() if response.content else {"ok": True}

    async def get_group_invite_link(self, group_id: str) -> str:
        """Fetch the invite link for a Meta WhatsApp group."""
        token = self.access_token
        if not token:
            raise RuntimeError("Set META_WHATSAPP_TOKEN in agent-orchestrator/.env.")
        url = f"https://graph.facebook.com/{self.api_version}/{group_id}/invite_link"
        headers = {"Authorization": f"Bearer {token}"}
        async with httpx.AsyncClient(timeout=20.0) as client:
            response = await client.get(url, headers=headers)
            response.raise_for_status()
            return str((response.json() or {}).get("invite_link") or "")

    async def list_groups(
        self,
        phone_number_id: Optional[str] = None,
        limit: int = 25,
    ) -> list[Dict[str, Any]]:
        """List active WhatsApp groups for a business phone number."""
        token = self.access_token
        pnid = phone_number_id or self.phone_number_id
        if not token or not pnid:
            raise RuntimeError("Set META_WHATSAPP_TOKEN and META_WHATSAPP_PHONE_NUMBER_ID in agent-orchestrator/.env.")
        url = f"https://graph.facebook.com/{self.api_version}/{pnid}/groups"
        headers = {"Authorization": f"Bearer {token}"}
        async with httpx.AsyncClient(timeout=20.0) as client:
            response = await client.get(url, params={"limit": limit}, headers=headers)
            response.raise_for_status()
            data = response.json() or {}
            return list((data.get("data") or {}).get("groups") or data.get("groups") or [])

    async def send_group_message(
        self,
        group_id: str,
        text: str,
        phone_number_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Send a text message to a WhatsApp group via Meta Cloud API."""
        token = self.access_token
        pnid = phone_number_id or self.phone_number_id
        if not token or not pnid:
            raise RuntimeError("Set META_WHATSAPP_TOKEN and META_WHATSAPP_PHONE_NUMBER_ID in agent-orchestrator/.env.")
        url = f"https://graph.facebook.com/{self.api_version}/{pnid}/messages"
        payload = {
            "messaging_product": "whatsapp",
            "recipient_type": "group",
            "to": group_id,
            "type": "text",
            "text": {"preview_url": False, "body": text},
        }
        headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}
        async with httpx.AsyncClient(timeout=20.0) as client:
            response = await client.post(url, json=payload, headers=headers)
            response.raise_for_status()
            return response.json()

    async def call_graph_api(
        self,
        method: str,
        path: str,
        params: Optional[Dict[str, Any]] = None,
        json_body: Optional[Dict[str, Any]] = None,
        phone_number_id: Optional[str] = None,
        waba_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Execute any Meta WhatsApp Cloud / Graph API operation dynamically."""
        token = self.access_token
        pnid = phone_number_id or self.phone_number_id
        resolved_waba = waba_id or self.waba_id or settings.META_WABA_ID
        if not token:
            raise RuntimeError("Set META_WHATSAPP_TOKEN in agent-orchestrator/.env.")

        clean_path = (path or "").strip().lstrip("/")
        if clean_path.startswith("http://") or clean_path.startswith("https://") or ".." in clean_path:
            raise ValueError("Only relative Meta Graph API paths are allowed.")
        for placeholder in ("{Version}", "{version}", "{api_version}"):
            clean_path = clean_path.replace(f"{placeholder}/", "").replace(placeholder, "")
        clean_path = clean_path.lstrip("/")

        if any(k in clean_path for k in ("{Phone-Number-ID}", "{phone_number_id}")):
            if not pnid:
                raise RuntimeError("META_WHATSAPP_PHONE_NUMBER_ID is required for this endpoint.")
            clean_path = clean_path.replace("{Phone-Number-ID}", pnid).replace("{phone_number_id}", pnid)
        if any(k in clean_path for k in ("{WABA-ID}", "{waba_id}", "{whatsapp_business_account_id}")):
            if not resolved_waba:
                raise RuntimeError("META_WABA_ID is required for this endpoint.")
            clean_path = (
                clean_path.replace("{WABA-ID}", resolved_waba)
                .replace("{waba_id}", resolved_waba)
                .replace("{whatsapp_business_account_id}", resolved_waba)
            )

        http_method = (method or "GET").upper()
        if http_method not in {"GET", "POST", "PUT", "PATCH", "DELETE"}:
            raise ValueError(f"Unsupported HTTP method: {http_method}")

        url = f"https://graph.facebook.com/{self.api_version}/{clean_path}"
        headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}
        async with httpx.AsyncClient(timeout=25.0) as client:
            response = await client.request(
                http_method,
                url,
                params=params or None,
                json=json_body if http_method in {"POST", "PUT", "PATCH"} else None,
                headers=headers,
            )
            response.raise_for_status()
            return response.json() if response.content else {"ok": True}
