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
    ):
        self.access_token = access_token or settings.META_WHATSAPP_TOKEN
        self.phone_number_id = phone_number_id or settings.META_WHATSAPP_PHONE_NUMBER_ID
        self.api_version = api_version or settings.META_WHATSAPP_API_VERSION

    async def send_text_message(
        self,
        to: str,
        text: str,
        phone_number_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Send a WhatsApp text message via Meta Cloud API."""
        token = self.access_token
        pnid = phone_number_id or self.phone_number_id
        if not token or not pnid:
            raise RuntimeError(
                "Set META_WHATSAPP_TOKEN and META_WHATSAPP_PHONE_NUMBER_ID in agent-orchestrator/.env."
            )

        url = f"https://graph.facebook.com/{self.api_version}/{pnid}/messages"
        payload = {
            "messaging_product": "whatsapp",
            "recipient_type": "individual",
            "to": to.replace("@c.us", ""),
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
        account_id = waba_id or settings.META_WABA_ID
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
        account_id = waba_id or settings.META_WABA_ID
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
