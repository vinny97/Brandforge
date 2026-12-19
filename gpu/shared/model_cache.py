"""Persistent Modal Volume helpers for caching model weights."""

from __future__ import annotations

from pathlib import Path

MODEL_CACHE_MOUNT = "/cache/models"


def get_model_cache_dir(model_id: str) -> Path:
    safe_name = model_id.replace("/", "--").strip()
    path = Path(MODEL_CACHE_MOUNT) / safe_name
    path.mkdir(parents=True, exist_ok=True)
    return path
