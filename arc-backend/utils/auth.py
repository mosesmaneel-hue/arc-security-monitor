import hashlib
import hmac
import logging
import os

from fastapi import Header, HTTPException, status

logger = logging.getLogger("arc.auth")


def hash_api_key(raw_key: str) -> str:
    return hashlib.sha256(raw_key.encode("utf-8")).hexdigest()


def _expected_key_hash() -> str | None:
    """Return configured SHA-256 hex digest for agent auth, if set.

    Supports either:
      - ARC_AGENT_KEY_HASH: pre-hashed SHA-256 hex digest (recommended in cloud)
      - ARC_AGENT_API_KEY: plaintext token (hashed in memory on check)
    """
    prehashed = os.getenv("ARC_AGENT_KEY_HASH", "").strip().lower()
    if prehashed:
        return prehashed
    plaintext = os.getenv("ARC_AGENT_API_KEY", "").strip()
    if plaintext:
        return hash_api_key(plaintext)
    return None


def _extract_token(authorization: str | None, x_agent_key: str | None) -> str | None:
    if x_agent_key and x_agent_key.strip():
        return x_agent_key.strip()
    if authorization:
        parts = authorization.strip().split(" ", 1)
        if len(parts) == 2 and parts[0].lower() == "bearer":
            return parts[1].strip()
    return None


def verify_agent_auth(
    authorization: str | None = Header(default=None),
    x_agent_key: str | None = Header(default=None),
):
    """FastAPI dependency protecting agent ingestion and heartbeat endpoints.

    In cloud mode (`ARC_CLOUD_MODE=true`), a configured agent key is REQUIRED.
    In local development without a configured key, prints a warning and allows
    loopback testing without blocking existing local test scripts.
    """
    expected = _expected_key_hash()
    cloud_mode = os.getenv("ARC_CLOUD_MODE", "false").lower() in ("1", "true", "yes")

    if not expected:
        if cloud_mode:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Server agent authentication key is not configured.",
            )
        logger.debug("Agent auth key not set; allowing request in local dev mode.")
        return True

    token = _extract_token(authorization, x_agent_key)
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing agent authentication credentials.",
        )

    supplied_hash = hash_api_key(token)
    if not hmac.compare_digest(supplied_hash, expected):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Invalid agent authentication token.",
        )

    return True
