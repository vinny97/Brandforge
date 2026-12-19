"""BrandForge Modal serverless GPU worker for asynchronous video generation."""

from __future__ import annotations

import os
import sys
import time
from pathlib import Path
from typing import Any, Literal

import modal
from fastapi import Depends, FastAPI, HTTPException
from pydantic import BaseModel, Field

ROOT_DIR = Path(__file__).resolve().parents[2]
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from gpu.config import (  # noqa: E402
    get_auth_secret_name,
    get_video_worker_config,
    get_weights_volume_name,
)
from gpu.shared.logging import get_logger, log_event  # noqa: E402
from gpu.shared.model_cache import MODEL_CACHE_MOUNT  # noqa: E402
from gpu.shared.validation import verify_bearer_token  # noqa: E402

WORKER_CONFIG = get_video_worker_config()
WEIGHTS_VOLUME = modal.Volume.from_name(get_weights_volume_name(), create_if_missing=True)
AUTH_SECRET = modal.Secret.from_name(get_auth_secret_name())

image = (
    modal.Image.debian_slim(python_version="3.11")
    .pip_install(
        "fastapi[standard]>=0.115.0",
        "pydantic>=2.9.0",
        "httpx>=0.27.0",
    )
    .env({"HF_HOME": MODEL_CACHE_MOUNT})
)

app = modal.App(WORKER_CONFIG.app_name)
logger = get_logger("brandforge.gpu.video")


class VideoGenerationPayload(BaseModel):
    model: str = Field(min_length=1)
    mode: Literal["image_to_video", "text_to_video"] = "image_to_video"
    prompt: str = Field(min_length=1, max_length=4000)
    aspect_ratio: str = "16:9"
    duration_seconds: int = Field(default=5, ge=2, le=15)
    source_image_url: str | None = None
    source_image_base64: str | None = None
    source_image_mime_type: str | None = None
    idempotency_key: str | None = None


@app.cls(
    image=image,
    gpu=WORKER_CONFIG.gpu,
    timeout=WORKER_CONFIG.timeout_seconds,
    scaledown_window=WORKER_CONFIG.scaledown_window_seconds,
    max_containers=WORKER_CONFIG.max_containers,
    min_containers=WORKER_CONFIG.min_containers,
    volumes={MODEL_CACHE_MOUNT: WEIGHTS_VOLUME},
    secrets=[AUTH_SECRET],
)
class VideoGenerationWorker:
    @modal.enter()
    def init_worker(self) -> None:
        self.default_model_id = os.getenv("MODAL_DEFAULT_VIDEO_MODEL", "wan-2.2")
        log_event(logger, "video_worker_ready", model=self.default_model_id)

    @modal.method()
    def run_video_job(self, payload: dict[str, Any]) -> dict[str, Any]:
        started = time.perf_counter()
        log_event(
            logger,
            "video_job_started",
            job_id=payload.get("idempotency_key"),
            model=payload.get("model"),
        )
        # Placeholder pipeline hook — wire your Wan / LTX-Video inference pipeline here.
        raise RuntimeError(
            "Video inference pipeline is not yet configured in gpu/workers/video_generation.py; "
            "connect your deployed Wan/LTX-Video app or pipeline."
        )


web_app = FastAPI(title="BrandForge Modal Video Worker")


@web_app.post("/submit")
async def submit_video(
    payload: VideoGenerationPayload,
    _: None = Depends(verify_bearer_token),
) -> dict[str, Any]:
    worker = VideoGenerationWorker()
    call = worker.run_video_job.spawn(payload.model_dump())
    return {
        "job_id": call.object_id,
        "status": "QUEUED",
        "progress_percent": 0,
    }


@web_app.get("/status/{job_id}")
async def get_video_status(
    job_id: str,
    _: None = Depends(verify_bearer_token),
) -> dict[str, Any]:
    call = modal.FunctionCall.from_id(job_id)
    try:
        output = call.get(timeout=0)
        return {
            "job_id": job_id,
            "status": "SUCCEEDED",
            "progress_percent": 100,
            **output,
        }
    except TimeoutError:
        return {
            "job_id": job_id,
            "status": "PROCESSING",
            "progress_percent": 50,
        }
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.function(image=image, secrets=[AUTH_SECRET])
@modal.asgi_app()
def api() -> FastAPI:
    return web_app
