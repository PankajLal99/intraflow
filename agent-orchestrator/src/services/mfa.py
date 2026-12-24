import base64
import hashlib
import io
import secrets
from datetime import datetime, timedelta
from urllib.parse import quote

import pyotp
import qrcode
from cryptography.fernet import Fernet
from fastapi import HTTPException, status

from src.auth.jwt import create_access_token, verify_token
from src.config.settings import settings


def _fernet() -> Fernet:
    key_material = settings.MFA_ENCRYPTION_KEY or settings.JWT_SECRET
    return Fernet(base64.urlsafe_b64encode(hashlib.sha256(key_material.encode()).digest()))


def encrypt_secret(secret: str) -> str:
    return _fernet().encrypt(secret.encode()).decode()


def decrypt_secret(value: str) -> str:
    return _fernet().decrypt(value.encode()).decode()


def secret_qr_data_url(uri: str) -> str:
    image = qrcode.make(uri)
    buffer = io.BytesIO()
    image.save(buffer, format="PNG")
    return "data:image/png;base64," + base64.b64encode(buffer.getvalue()).decode()


def create_enrollment(email: str) -> tuple[str, str, str]:
    secret = pyotp.random_base32()
    uri = pyotp.totp.TOTP(secret).provisioning_uri(name=email, issuer_name="IntraFlow")
    return secret, uri, secret_qr_data_url(uri)


def _recovery_code() -> str:
    raw = secrets.token_hex(8).upper()
    return f"{raw[:4]}-{raw[4:8]}-{raw[8:12]}-{raw[12:16]}"


def create_recovery_codes() -> tuple[list[str], list[str]]:
    codes = [_recovery_code() for _ in range(8)]
    return codes, [hash_code(code) for code in codes]


def hash_code(value: str) -> str:
    return hashlib.sha256(value.strip().upper().encode()).hexdigest()


def verify_mfa(principal, code: str) -> str:
    if not principal.mfa_secret_encrypted:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Two-factor authentication is not enabled.")
    normalized = code.strip().upper().replace(" ", "")
    recovery_hashes = list(principal.mfa_recovery_hashes or [])
    candidate_hash = hash_code(normalized)
    if candidate_hash in recovery_hashes:
        principal.mfa_recovery_hashes = [item for item in recovery_hashes if item != candidate_hash]
        return "recovery_code"

    totp = pyotp.TOTP(decrypt_secret(principal.mfa_secret_encrypted))
    if not totp.verify(normalized, valid_window=1):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid verification code.")
    now_step = int(datetime.utcnow().timestamp()) // 30
    if principal.mfa_last_used_step is not None and now_step <= principal.mfa_last_used_step:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="That verification code was already used.")
    principal.mfa_last_used_step = now_step
    return "totp"


def create_challenge(principal, scope: str, claims: dict[str, str]) -> str:
    nonce = secrets.token_urlsafe(24)
    principal.mfa_challenge_nonce_hash = hashlib.sha256(nonce.encode()).hexdigest()
    return create_access_token(
        {
            **claims,
            "scope": scope,
            "purpose": "mfa_challenge",
            "nonce": nonce,
            "token_version": int(principal.token_version or 0),
        },
        expires_delta=timedelta(minutes=5),
    )


def validate_challenge(token: str, principal, expected_scope: str) -> dict:
    payload = verify_token(token)
    if (
        payload.get("purpose") != "mfa_challenge"
        or payload.get("scope") != expected_scope
        or int(payload.get("token_version", 0)) != int(principal.token_version or 0)
    ):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid verification challenge.")
    nonce = str(payload.get("nonce") or "")
    nonce_hash = hashlib.sha256(nonce.encode()).hexdigest()
    if not nonce or nonce_hash != principal.mfa_challenge_nonce_hash:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Verification challenge expired or was already used.")
    return payload


def confirm_replay_protection(principal) -> None:
    principal.mfa_challenge_nonce_hash = None
