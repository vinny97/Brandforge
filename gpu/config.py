"""Centralized configuration for BrandForge Modal GPU infrastructure."""

from __future__ import annotations

import os
from dataclasses import dataclass
from typing import Literal

EnvironmentName = Literal["staging", "production"]
GpuType = Literal["T4", "L4", "L40S", "A10G", "A100", "A100-80GB", "H100"]


@dataclass(frozen=True)
class WorkerConfig:
    app_name: str
    gpu: GpuType
    timeout_seconds: int
    scaledown_window_seconds: int
    max_containers: int
    min_containers: int = 0
    memory_mb: int = 16384


def get_environment() -> EnvironmentName:
    raw = os.getenv("MODAL_ENVIRONMENT", "staging").strip().lower()
    return "production" if raw == "production" else "staging"


def get_weights_volume_name(env: EnvironmentName | None = None) -> str:
    resolved = env or get_environment()
    return os.getenv("MODAL_WEIGHTS_VOLUME", f"brandforge-model-weights-{resolved}")


def get_auth_secret_name(env: EnvironmentName | None = None) -> str:
    resolved = env or get_environment()
    return os.getenv("MODAL_AUTH_SECRET_NAME", f"brandforge-modal-auth-{resolved}")


def get_image_worker_config(env: EnvironmentName | None = None) -> WorkerConfig:
    resolved = env or get_environment()
    is_prod = resolved == "production"
    return WorkerConfig(
        app_name=os.getenv("MODAL_IMAGE_APP", "brandforge-images"),
        gpu=os.getenv("MODAL_IMAGE_GPU", "L40S"),  # type: ignore[arg-type]
        timeout_seconds=int(os.getenv("MODAL_IMAGE_TIMEOUT_SECONDS", "180")),
        scaledown_window_seconds=int(
            os.getenv("MODAL_IMAGE_SCALEDOWN_SECONDS", "120" if is_prod else "60")
        ),
        max_containers=int(os.getenv("MODAL_IMAGE_MAX_CONTAINERS", "10" if is_prod else "2")),
        min_containers=int(os.getenv("MODAL_IMAGE_MIN_CONTAINERS", "0")),
    )


def get_video_worker_config(env: EnvironmentName | None = None) -> WorkerConfig:
    resolved = env or get_environment()
    is_prod = resolved == "production"
    return WorkerConfig(
        app_name=os.getenv("MODAL_VIDEO_APP", "brandforge-videos"),
        gpu=os.getenv("MODAL_VIDEO_GPU", "A100-80GB"),  # type: ignore[arg-type]
        timeout_seconds=int(os.getenv("MODAL_VIDEO_TIMEOUT_SECONDS", "600")),
        scaledown_window_seconds=int(
            os.getenv("MODAL_VIDEO_SCALEDOWN_SECONDS", "180" if is_prod else "60")
        ),
        max_containers=int(os.getenv("MODAL_VIDEO_MAX_CONTAINERS", "5" if is_prod else "1")),
        min_containers=int(os.getenv("MODAL_VIDEO_MIN_CONTAINERS", "0")),
    )
