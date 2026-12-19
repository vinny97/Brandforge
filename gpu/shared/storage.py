"""Object storage upload helpers for BrandForge Modal workers."""

from __future__ import annotations

import httpx


async def upload_to_signed_url(
    signed_upload_url: str,
    data: bytes,
    content_type: str,
    timeout_seconds: float = 60.0,
) -> None:
    """Upload generated media directly from Modal to object storage via a signed URL."""
    async with httpx.AsyncClient(timeout=timeout_seconds) as client:
        response = await client.put(
            signed_upload_url,
            content=data,
            headers={"Content-Type": content_type},
        )
        response.raise_for_status()
