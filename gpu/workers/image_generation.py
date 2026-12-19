"""BrandForge Modal serverless GPU worker for image generation."""

from __future__ import annotations

import os
import sys
import time
from pathlib import Path
from typing import Any

import modal
from fastapi import Depends
from pydantic import BaseModel, Field

ROOT_DIR = Path(__file__).resolve().parents[2]
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from gpu.config import (  # noqa: E402
    get_auth_secret_name,
    get_image_worker_config,
    get_weights_volume_name,
)
from gpu.shared.logging import get_logger, log_event  # noqa: E402
from gpu.shared.model_cache import MODEL_CACHE_MOUNT  # noqa: E402
from gpu.shared.validation import clamp_dimensions, verify_bearer_token  # noqa: E402

WORKER_CONFIG = get_image_worker_config()
WEIGHTS_VOLUME = modal.Volume.from_name(get_weights_volume_name(), create_if_missing=True)
AUTH_SECRET = modal.Secret.from_name(get_auth_secret_name())

image = (
    modal.Image.debian_slim(python_version="3.11")
    .pip_install(
        "fastapi[standard]>=0.115.0",
        "pydantic>=2.9.0",
        "torch>=2.4.0",
        "diffusers>=0.31.0",
        "transformers>=4.45.0",
        "accelerate>=1.0.0",
        "safetensors>=0.4.5",
        "pillow>=10.4.0",
    )
    .env({"HF_HOME": MODEL_CACHE_MOUNT})
)

app = modal.App(WORKER_CONFIG.app_name)
logger = get_logger("brandforge.gpu.image")


class ImageGenerationPayload(BaseModel):
    model: str = Field(default="black-forest-labs/FLUX.1-schnell")
    prompt: str = Field(min_length=1, max_length=4000)
    negative_prompt: str | None = Field(default=None, max_length=2000)
    width: int = Field(default=1024, ge=64, le=2048)
    height: int = Field(default=1024, ge=64, le=2048)
    aspect_ratio: str | None = None
    quality: str | None = None
    steps: int | None = Field(default=None, ge=1, le=50)
    seed: int | None = None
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
class ImageGenerationWorker:
    @modal.enter()
    def load_models(self) -> None:
        import torch
        from diffusers import FluxPipeline

        self.default_model_id = os.getenv(
            "MODAL_DEFAULT_IMAGE_MODEL", "black-forest-labs/FLUX.1-schnell"
        )
        log_event(logger, "worker_initializing", model=self.default_model_id)
        self.pipe = FluxPipeline.from_pretrained(
            self.default_model_id,
            torch_dtype=torch.bfloat16,
            cache_dir=MODEL_CACHE_MOUNT,
        ).to("cuda")
        WEIGHTS_VOLUME.commit()
        log_event(logger, "worker_ready", model=self.default_model_id)

    @modal.method()
    def generate_image(self, payload: dict[str, Any]) -> dict[str, Any]:
        import base64
        import io
        import torch

        started = time.perf_counter()
        width, height = clamp_dimensions(int(payload["width"]), int(payload["height"]))
        steps = int(payload.get("steps") or (4 if "schnell" in self.default_model_id.lower() else 28))
        seed = payload.get("seed")
        generator = (
            torch.Generator(device="cuda").manual_seed(int(seed))
            if seed is not None
            else None
        )

        result = self.pipe(
            prompt=payload["prompt"],
            width=width,
            height=height,
            num_inference_steps=steps,
            guidance_scale=0.0 if "schnell" in self.default_model_id.lower() else 3.5,
            generator=generator,
        )
        pil_image = result.images[0]
        buffer = io.BytesIO()
        pil_image.save(buffer, format="PNG")
        encoded = base64.b64encode(buffer.getvalue()).decode("ascii")
        elapsed_ms = int((time.perf_counter() - started) * 1000)

        log_event(
            logger,
            "image_generated",
            job_id=payload.get("idempotency_key"),
            model=self.default_model_id,
            latency_ms=elapsed_ms,
            width=width,
            height=height,
        )
        return {
            "id": payload.get("idempotency_key") or f"modal-img-{int(time.time() * 1000)}",
            "status": "SUCCEEDED",
            "image_base64": f"data:image/png;base64,{encoded}",
            "mime_type": "image/png",
            "width": width,
            "height": height,
            "execution_time_ms": elapsed_ms,
        }


@app.function(image=image, secrets=[AUTH_SECRET])
@modal.fastapi_endpoint(method="POST", docs=True)
def generate(
    payload: ImageGenerationPayload,
    _: None = Depends(verify_bearer_token),
) -> dict[str, Any]:
    worker = ImageGenerationWorker()
    return worker.generate_image.remote(payload.model_dump())
