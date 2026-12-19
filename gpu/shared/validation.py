"""Request authentication and parameter validation for Modal workers."""

from __future__ import annotations

import hmac
import os
from fastapi import Header, HTTPException


def verify_bearer_token(authorization: str | None = Header(default=None)) -> None:
    expected = os.getenv("MODAL_API_TOKEN", "").strip()
    if not expected:
        raise HTTPException(
            status_code=503,
            detail="MODAL_API_TOKEN is not configured on this worker.",
        )
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing Bearer token.")
    provided = authorization.removeprefix("Bearer ").strip()
    if not hmac.compare_digest(provided, expected):
        raise HTTPException(status_code=403, detail="Invalid Bearer token.")


def clamp_dimensions(width: int, height: int, max_side: int = 2048) -> tuple[int, int]:
    if width < 64 or height < 64 or width > max_side or height > max_side:
        raise HTTPException(
            status_code=400,
            detail=f"Dimensions must be between 64 and {max_side} pixels.",
        )
    return width - (width % 8), height - (height % 8)
