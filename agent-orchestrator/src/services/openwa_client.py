"""
OpenWA API client for sending WhatsApp messages
"""

import logging
import re
import httpx
from typing import List, Dict, Any, Optional
from src.config.settings import settings

logger = logging.getLogger(__name__)


def format_openwa_chat_id(target: str) -> str:
    """Normalize a phone number or WhatsApp JID into an OpenWA chatId."""
    raw = (target or "").strip()
    if not raw:
        return ""
    if raw.endswith("@c.us") or raw.endswith("@g.us"):
        return raw
    digits = re.sub(r"\D", "", raw)
    if len(digits) == 10 and digits[0] in "6789":
        digits = f"91{digits}"
    return f"{digits}@c.us" if digits else raw


class OpenWAClient:
    """Client for interacting with OpenWA API"""
    
    def __init__(self):
        self.base_url = settings.OPENWA_API_URL
        self.api_key = settings.OPENWA_API_KEY
        self.headers = {
            "Content-Type": "application/json"
        }
        if self.api_key:
            self.headers["Authorization"] = f"Bearer {self.api_key}"
    
    async def send_text_message(
        self,
        session_id: str,
        to: str,
        text: str
    ) -> Dict[str, Any]:
        """
        Send a text message via OpenWA
        
        Args:
            session_id: WhatsApp session ID
            to: Recipient phone number
            text: Message text
            
        Returns:
            API response
        """
        url = f"{self.base_url}/{session_id}/sendText"
        chat_id = format_openwa_chat_id(to)

        payload = {
            "chatId": chat_id,
            "text": text
        }
        
        try:
            async with httpx.AsyncClient(timeout=30.0) as client:
                response = await client.post(
                    url,
                    json=payload,
                    headers=self.headers
                )
                response.raise_for_status()
                
                result = response.json()
                logger.info(f"Text message sent to {to}")
                return result
                
        except httpx.HTTPError as e:
            logger.error(f"Error sending text message: {str(e)}")
            raise
    
    async def send_button_message(
        self,
        session_id: str,
        to: str,
        text: str,
        buttons: List[Dict[str, str]]
    ) -> Dict[str, Any]:
        """
        Send a message with buttons
        
        Args:
            session_id: WhatsApp session ID
            to: Recipient phone number
            text: Message text
            buttons: List of button objects
            
        Returns:
            API response
        """
        url = f"{self.base_url}/{session_id}/sendButtons"
        
        formatted_buttons = [
            {"buttonText": {"displayText": btn["text"]}, "buttonId": btn["id"]}
            for btn in buttons
        ]
        
        payload = {
            "chatId": to,
            "body": text,
            "buttons": formatted_buttons
        }
        
        try:
            async with httpx.AsyncClient(timeout=30.0) as client:
                response = await client.post(
                    url,
                    json=payload,
                    headers=self.headers
                )
                response.raise_for_status()
                
                result = response.json()
                logger.info(f"Button message sent to {to}")
                return result
                
        except httpx.HTTPError as e:
            logger.error(f"Error sending button message: {str(e)}")
            raise
    
    async def send_list_message(
        self,
        session_id: str,
        to: str,
        title: str,
        description: str,
        button_text: str,
        sections: List[Dict[str, Any]]
    ) -> Dict[str, Any]:
        """
        Send a message with list options
        
        Args:
            session_id: WhatsApp session ID
            to: Recipient phone number
            title: List title
            description: List description
            button_text: Button text to open list
            sections: List sections with rows
            
        Returns:
            API response
        """
        url = f"{self.base_url}/{session_id}/sendListMessage"
        
        payload = {
            "chatId": to,
            "title": title,
            "description": description,
            "buttonText": button_text,
            "sections": sections
        }
        
        try:
            async with httpx.AsyncClient(timeout=30.0) as client:
                response = await client.post(
                    url,
                    json=payload,
                    headers=self.headers
                )
                response.raise_for_status()
                
                result = response.json()
                logger.info(f"List message sent to {to}")
                return result
                
        except httpx.HTTPError as e:
            logger.error(f"Error sending list message: {str(e)}")
            raise
    
    async def get_session_status(self, session_id: str) -> Dict[str, Any]:
        """
        Get WhatsApp session status
        
        Args:
            session_id: WhatsApp session ID
            
        Returns:
            Session status
        """
        url = f"{self.base_url}/{session_id}/status"
        
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                response = await client.get(url, headers=self.headers)
                response.raise_for_status()
                return response.json()
                
        except httpx.HTTPError as e:
            logger.error(f"Error getting session status: {str(e)}")
            raise

    async def start_session(self, session_id: str, webhook_url: Optional[str] = None) -> Dict[str, Any]:
        """Start or initialize an OpenWA session."""
        url = f"{self.base_url}/{session_id}/start"
        payload: Dict[str, Any] = {}
        if webhook_url:
            payload["webhook"] = webhook_url
        async with httpx.AsyncClient(timeout=15.0) as client:
            response = await client.post(url, json=payload, headers=self.headers)
            response.raise_for_status()
            return response.json()

    async def get_qr_code(self, session_id: str) -> Dict[str, Any]:
        """Fetch QR code for pairing an OpenWA session."""
        url = f"{self.base_url}/{session_id}/qr"
        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.get(url, headers=self.headers)
            response.raise_for_status()
            return response.json()

    async def logout_session(self, session_id: str) -> Dict[str, Any]:
        """Disconnect / logout an OpenWA session."""
        url = f"{self.base_url}/{session_id}/logout"
        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.post(url, headers=self.headers)
            response.raise_for_status()
            return response.json()

    async def send_image_message(
        self,
        session_id: str,
        to: str,
        image_base64: str,
        filename: str = "image.png",
        caption: str = "",
    ) -> Dict[str, Any]:
        """Send a base64 PNG/image via OpenWA."""
        url = f"{self.base_url}/{session_id}/sendImage"
        data_uri = image_base64 if image_base64.startswith("data:") else f"data:image/png;base64,{image_base64}"
        payload = {
            "chatId": format_openwa_chat_id(to),
            "file": data_uri,
            "filename": filename or "image.png",
            "caption": caption or "",
        }
        async with httpx.AsyncClient(timeout=30.0) as client:
            response = await client.post(url, json=payload, headers=self.headers)
            response.raise_for_status()
            return response.json()

    async def join_group_by_link(self, session_id: str, invite_link_or_code: str) -> Optional[str]:
        """Join a WhatsApp group via invite link/code on OpenWA and return its @g.us JID if available."""
        raw = (invite_link_or_code or "").strip()
        if not raw:
            return None
        match = re.search(r"chat\.whatsapp\.com/([A-Za-z0-9]+)", raw)
        code = match.group(1) if match else raw.split("?")[0].strip("/")
        link = f"https://chat.whatsapp.com/{code}"
        async with httpx.AsyncClient(timeout=20.0) as client:
            for endpoint, payload in (
                (f"{self.base_url}/{session_id}/joinGroupViaLink", {"link": link}),
                (f"{self.base_url}/{session_id}/joinChatByLink", {"link": link}),
            ):
                try:
                    resp = await client.post(endpoint, json=payload, headers=self.headers)
                    if resp.status_code < 400 and resp.content:
                        data = resp.json() or {}
                        gid = str(
                            data.get("gid")
                            or data.get("groupId")
                            or data.get("id")
                            or (data.get("response") or {}).get("_serialized")
                            or ""
                        ).strip()
                        if gid.endswith("@g.us"):
                            return gid
                except Exception:
                    continue
        return None
