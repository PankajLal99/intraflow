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
        self.base_url = settings.OPENWA_API_URL.rstrip("/")
        self.api_key = settings.OPENWA_API_KEY
        self.headers = {
            "Content-Type": "application/json"
        }
        if self.api_key:
            self.headers["X-API-Key"] = self.api_key
            self.headers["Authorization"] = f"Bearer {self.api_key}"

    async def _resolve_session_ref(self, client: httpx.AsyncClient, session_id: str) -> str:
        """Resolve a session name (e.g. 'manish-traders-wa') to its OpenWA session UUID if needed."""
        try:
            resp = await client.get(f"{self.base_url}/sessions", headers=self.headers)
            if resp.status_code < 400:
                data = resp.json()
                items = data.get("data") if isinstance(data, dict) else data
                if isinstance(items, list):
                    for item in items:
                        if isinstance(item, dict) and (item.get("name") == session_id or item.get("id") == session_id):
                            return str(item.get("id") or session_id)
        except Exception:
            pass
        return session_id
    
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
        chat_id = format_openwa_chat_id(to)
        payload = {"chatId": chat_id, "text": text}

        try:
            async with httpx.AsyncClient(timeout=30.0) as client:
                ref = await self._resolve_session_ref(client, session_id)
                url = f"{self.base_url}/sessions/{ref}/messages/send-text"
                response = await client.post(url, json=payload, headers=self.headers)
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
        """Get WhatsApp session status from OpenWA."""
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                ref = await self._resolve_session_ref(client, session_id)
                response = await client.get(f"{self.base_url}/sessions/{ref}", headers=self.headers)
                response.raise_for_status()
                return response.json()
        except httpx.HTTPError as e:
            logger.error(f"Error getting session status: {str(e)}")
            raise

    async def start_session(self, session_id: str, webhook_url: Optional[str] = None) -> Dict[str, Any]:
        """Create (if needed) and start an OpenWA session."""
        async with httpx.AsyncClient(timeout=20.0) as client:
            ref = await self._resolve_session_ref(client, session_id)
            if ref == session_id:
                create_resp = await client.post(
                    f"{self.base_url}/sessions",
                    json={"name": session_id},
                    headers=self.headers,
                )
                if create_resp.status_code < 400:
                    created = create_resp.json() or {}
                    ref = str(created.get("id") or ref)
                else:
                    ref = await self._resolve_session_ref(client, session_id)
            start_resp = await client.post(f"{self.base_url}/sessions/{ref}/start", headers=self.headers)
            if start_resp.status_code == 400 and "already" in start_resp.text.lower():
                status_resp = await client.get(f"{self.base_url}/sessions/{ref}", headers=self.headers)
                status_resp.raise_for_status()
                return status_resp.json()
            start_resp.raise_for_status()
            return start_resp.json()

    async def get_qr_code(self, session_id: str) -> Dict[str, Any]:
        """Fetch QR code for pairing an OpenWA session."""
        async with httpx.AsyncClient(timeout=15.0) as client:
            ref = await self._resolve_session_ref(client, session_id)
            response = await client.get(f"{self.base_url}/sessions/{ref}/qr", headers=self.headers)
            response.raise_for_status()
            return response.json()

    async def logout_session(self, session_id: str) -> Dict[str, Any]:
        """Disconnect / logout an OpenWA session."""
        async with httpx.AsyncClient(timeout=10.0) as client:
            ref = await self._resolve_session_ref(client, session_id)
            response = await client.post(f"{self.base_url}/sessions/{ref}/logout", headers=self.headers)
            response.raise_for_status()
            return response.json()

    async def send_typing_state(self, session_id: str, to: str, state: str = "typing") -> None:
        """Best-effort human-like typing/paused presence indicator before sending."""
        chat_id = format_openwa_chat_id(to)
        if not chat_id:
            return
        try:
            async with httpx.AsyncClient(timeout=5.0) as client:
                ref = await self._resolve_session_ref(client, session_id)
                await client.post(
                    f"{self.base_url}/sessions/{ref}/chats/typing",
                    json={"chatId": chat_id, "state": state},
                    headers=self.headers,
                )
        except Exception:
            pass

    async def send_image_message(
        self,
        session_id: str,
        to: str,
        image_base64: str,
        filename: str = "image.png",
        caption: str = "",
        mimetype: str = "image/png",
    ) -> Dict[str, Any]:
        """Send a base64 PNG/image via OpenWA."""
        raw_b64 = image_base64.split(",", 1)[1] if image_base64.startswith("data:") and "," in image_base64 else image_base64
        payload: Dict[str, Any] = {
            "chatId": format_openwa_chat_id(to),
            "base64": raw_b64,
            "mimetype": mimetype or "image/png",
            "filename": filename or "image.png",
        }
        if caption:
            payload["caption"] = caption
        async with httpx.AsyncClient(timeout=30.0) as client:
            ref = await self._resolve_session_ref(client, session_id)
            response = await client.post(
                f"{self.base_url}/sessions/{ref}/messages/send-image",
                json=payload,
                headers=self.headers,
            )
            response.raise_for_status()
            return response.json()

    async def send_document_message(
        self,
        session_id: str,
        to: str,
        document_base64: str,
        filename: str = "document.pdf",
        caption: str = "",
        mimetype: str = "application/pdf",
    ) -> Dict[str, Any]:
        """Send a base64 PDF or generic file via OpenWA send-document."""
        raw_b64 = document_base64.split(",", 1)[1] if document_base64.startswith("data:") and "," in document_base64 else document_base64
        payload: Dict[str, Any] = {
            "chatId": format_openwa_chat_id(to),
            "base64": raw_b64,
            "mimetype": mimetype or "application/pdf",
            "filename": filename or "document.pdf",
        }
        if caption:
            payload["caption"] = caption
        async with httpx.AsyncClient(timeout=60.0) as client:
            ref = await self._resolve_session_ref(client, session_id)
            response = await client.post(
                f"{self.base_url}/sessions/{ref}/messages/send-document",
                json=payload,
                headers=self.headers,
            )
            response.raise_for_status()
            return response.json()

    async def get_joined_groups(self, session_id: str) -> Optional[List[Dict[str, Any]]]:
        """Return list of WhatsApp groups the session is already a member of, or None on error."""
        async with httpx.AsyncClient(timeout=15.0) as client:
            ref = await self._resolve_session_ref(client, session_id)
            try:
                resp = await client.get(
                    f"{self.base_url}/sessions/{ref}/groups",
                    headers=self.headers,
                )
                if resp.status_code < 400 and resp.content:
                    data = resp.json()
                    if isinstance(data, list):
                        return data
            except Exception:
                pass
        return None

    async def get_group_info(self, session_id: str, group_id: str) -> Optional[Dict[str, Any]]:
        """Fetch metadata/settings (including isReadOnly / announce) for a single @g.us group."""
        gid = (group_id or "").strip()
        if not gid.endswith("@g.us"):
            return None
        async with httpx.AsyncClient(timeout=15.0) as client:
            ref = await self._resolve_session_ref(client, session_id)
            try:
                resp = await client.get(
                    f"{self.base_url}/sessions/{ref}/groups/{gid}",
                    headers=self.headers,
                )
                if resp.status_code < 400 and resp.content:
                    data = resp.json()
                    if isinstance(data, dict):
                        return data
            except Exception:
                pass
        return None

    async def resolve_joined_group_by_invite(
        self,
        session_id: str,
        invite_link: str = "",
        group_name: str = "",
    ) -> Optional[Dict[str, Any]]:
        """Check if session is already in a group matching `invite_link` or `group_name` without joining."""
        raw = (invite_link or "").strip()
        match = re.search(r"chat\.whatsapp\.com/([A-Za-z0-9]+)", raw)
        want_code = match.group(1) if match else ""
        want_name = re.sub(r"[^a-z0-9]+", " ", (group_name or "").lower()).strip()

        async with httpx.AsyncClient(timeout=20.0) as client:
            ref = await self._resolve_session_ref(client, session_id)
            try:
                resp = await client.get(f"{self.base_url}/sessions/{ref}/groups", headers=self.headers)
                if resp.status_code >= 400 or not resp.content:
                    err_msg = ""
                    try:
                        err_msg = str((resp.json() or {}).get("message") or "")
                    except Exception:
                        err_msg = resp.text[:200] if resp.text else ""
                    if "not started" in err_msg.lower() or "disconnected" in err_msg.lower():
                        return {"error": "session_not_started", "detail": err_msg}
                    return None
                groups = resp.json()
                if not isinstance(groups, list):
                    return None
            except Exception:
                return None

            joined_by_id: Dict[str, Dict[str, Any]] = {}
            for g in groups:
                if not isinstance(g, dict):
                    continue
                gid = str(g.get("id") or "").strip()
                if gid.endswith("@g.us"):
                    joined_by_id[gid] = g

            # 1. Exact invite-code lookup via read-only /groups/join-info (1 call, never joins, avoids 429)
            if want_code:
                try:
                    ji_resp = await client.get(
                        f"{self.base_url}/sessions/{ref}/groups/join-info",
                        params={"code": want_code},
                        headers=self.headers,
                    )
                    if ji_resp.status_code < 400 and ji_resp.content:
                        ji_data = ji_resp.json() or {}
                        gid = str(ji_data.get("id") or "").strip()
                        if gid and gid in joined_by_id:
                            return {
                                "id": gid,
                                "name": str(joined_by_id[gid].get("name") or ji_data.get("name") or ""),
                                "matched_by": "invite_code",
                            }
                except Exception:
                    pass

            # 2. Fallback: normalized group name match on already-joined groups (in-memory, 0 extra calls)
            if want_name:
                for gid, g in joined_by_id.items():
                    gname = re.sub(r"[^a-z0-9]+", " ", str(g.get("name") or "").lower()).strip()
                    if gname == want_name or want_name in gname or gname in want_name:
                        return {"id": gid, "name": str(g.get("name") or ""), "matched_by": "group_name"}

        return None

    async def join_group_by_link(self, session_id: str, invite_link_or_code: str) -> Optional[str]:
        """Join a WhatsApp group via invite link/code on OpenWA and return its @g.us JID if available."""
        raw = (invite_link_or_code or "").strip()
        if not raw:
            return None
        match = re.search(r"chat\.whatsapp\.com/([A-Za-z0-9]+)", raw)
        code = match.group(1) if match else raw.split("?")[0].strip("/")
        async with httpx.AsyncClient(timeout=20.0) as client:
            ref = await self._resolve_session_ref(client, session_id)
            try:
                resp = await client.post(
                    f"{self.base_url}/sessions/{ref}/groups/join",
                    json={"inviteCode": code},
                    headers=self.headers,
                )
                if resp.status_code < 400 and resp.content:
                    data = resp.json() or {}
                    gid = str(
                        data.get("gid")
                        or data.get("groupId")
                        or data.get("id")
                        or (data.get("group") or {}).get("id")
                        or ""
                    ).strip()
                    if gid.endswith("@g.us"):
                        return gid
            except Exception:
                pass
        return None
