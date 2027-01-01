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
    """Handles Wan2.2 and LTX-Video image-to-video generation on Modal GPUs."""

    @modal.enter()
    def load_models(self) -> None:
        import torch

        self.default_model_id = os.getenv(
            "MODAL_DEFAULT_VIDEO_MODEL", "wan-2.2-i2v"
        )
        log_event(logger, "worker_initializing", model=self.default_model_id)

        if self.default_model_id.startswith("ltx-"):
            self._load_ltx_video()
        else:
            self._load_wan()

        WEIGHTS_VOLUME.commit()
        log_event(logger, "video_worker_ready", model=self.default_model_id)

    def _load_wan(self) -> None:
        import torch
        from diffusers import DiffusionPipeline
        from diffusers.utils import export_to_video

        model_map = {
            "wan-2.2": "Wan-AI/Wan2.2-TI2V-5B-Diffusers",
            "wan-a14b": "Wan-AI/Wan2.2-I2V-A14B-Diffusers",
        }
        model_id = model_map.get(self.default_model_id, model_map["wan-2.2"])

        dtype = torch.bfloat16
        device = "cuda"

        self.pipe = DiffusionPipeline.from_pretrained(
            model_id,
            torch_dtype=dtype,
            cache_dir=MODEL_CACHE_MOUNT,
        ).to(device)

        self.pipe.watermark = None
        self.export_fn = export_to_video
        log_event(logger, "wan_loaded", model_id=model_id)

    def _load_ltx_video(self) -> None:
        import torch
        from diffusers import DiffusionPipeline

        model_id = "Lightricks/LTX-Video"
        device = "cuda"

        self.pipe = DiffusionPipeline.from_pretrained(
            model_id,
            torch_dtype=torch.float16,
            cache_dir=MODEL_CACHE_MOUNT,
        ).to(device)

        log_event(logger, "ltx_loaded", model_id=model_id)

    @modal.method()
    def run_video_job(self, payload: dict[str, Any]) -> dict[str, Any]:
        import base64
        import io
        import numpy as np
        import subprocess
        import tempfile
        import torch
        from PIL import Image

        started = time.perf_counter()
        job_id = payload.get("idempotency_key") or f"video-{int(time.time()*1000)}"

        prompt = payload.get("prompt", "")
        mode = payload.get("mode", "image_to_video")
        duration = payload.get("duration_seconds", 5)
        fps = payload.get("fps", 6)
        num_frames = payload.get("num_frames", (duration * fps) // 2 * 2 + 1)
        seed = payload.get("seed")

        generator = (
            torch.Generator(device="cuda").manual_seed(int(seed))
            if seed is not None
            else None
        )

        guidance_scale = float(payload.get("guidance_scale", 3.5))

        source_image = None
        if payload.get("source_image_base64"):
            data = payload["source_image_base64"]
            if isinstance(data, str) and data.startswith("data:"):
                data = data.split(",", 1)[1]
            image_bytes = base64.b64decode(data)
        elif payload.get("source_image_url"):
            import urllib.request
            req = urllib.request.Request(
                payload["source_image_url"],
                headers={"User-Agent": "BrandForge-GPU/1.0"}
            )
            with urllib.request.urlopen(req, timeout=10) as resp:
                image_bytes = resp.read()
        else:
            image_bytes = None

        if image_bytes:
            img = Image.open(io.BytesIO(image_bytes)).convert("RGB")
            source_image = img.resize((768, 768), Image.Resampling.LANCZOS)

        negative_prompt = payload.get("negative_prompt")

        try:
            if self.default_model_id.startswith("ltx-"):
                result = self.pipe(
                    prompt=prompt,
                    image=source_image,
                    num_frames=num_frames,
                    num_inference_steps=25,
                    guidance_scale=guidance_scale,
                    generator=generator,
                )
            else:
                result = self.pipe(
                    prompt=prompt,
                    negative_prompt=negative_prompt or "",
                    image=source_image,
                    width=576,
                    height=1024,
                    num_frames=num_frames,
                    num_inference_steps=30,
                    guidance_scale=guidance_scale,
                    generator=generator,
                )

            frames = result.frames[0]
            video_tensor = self.pipe.numpy_to_pt(frames)
            elapsed_ms = int((time.perf_counter() - started) * 1000)

            # Encode to MP4 via ffmpeg
            w, h = 576, 1024
            frame_array = ((video_tensor.cpu().numpy() * 127.5) + 128).clip(0, 255).astype(np.uint8)

            with tempfile.NamedTemporaryFile(suffix=".mp4", delete=False) as tmp:
                temp_path = tmp.name

            cmd = [
                "ffmpeg", "-y", "-f", "rawvideo",
                "-vcodec", "rawvideo",
                "-s", f"{w}x{h}",
                "-pix_fmt", "rgb24",
                "-r", str(fps),
                "-i", "-",
                "-c:v", "libx264",
                "-pix_fmt", "yuv420p",
                "-preset", "ultrafast",
                "-crf", "23",
                temp_path,
            ]
            process = subprocess.run(cmd, input=frame_array.tobytes(), capture_output=True, timeout=300)

            if process.returncode != 0:
                raise RuntimeError(f"FFmpeg encoding failed: {process.stderr.decode()}")

            with open(temp_path, "rb") as f:
                encoded = base64.b64encode(f.read()).decode("ascii")
            os.unlink(temp_path)

            log_event(
                logger,
                "video_generated",
                job_id=job_id,
                model=self.default_model_id,
                latency_ms=elapsed_ms,
                duration_s=duration,
            )

            return {
                "id": job_id,
                "status": "SUCCEEDED",
                "video_base64": f"data:video/mp4;base64,{encoded}",
                "mime_type": "video/mp4",
                "duration_seconds": duration,
                "execution_time_ms": elapsed_ms,
            }

        except Exception as exc:
            elapsed_ms = int((time.perf_counter() - started) * 1000)
            log_event(logger, "video_failed", job_id=job_id, error=str(exc))
            raise RuntimeError(f"Video generation failed after {elapsed_ms}ms: {exc}")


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
