# BrandForge Modal GPU Infrastructure

Serverless GPU workers for BrandForge image and video generation, deployed on [Modal](https://modal.com) and invoked server-to-server by BrandForge's `lib/ai-media/` router.

## Structure

```text
gpu/
├── config.py             # Environment, GPU tier, scaling, and volume configuration
├── deploy.py             # CLI helper to deploy all enabled Modal apps
├── requirements.txt      # Python dependencies for Modal worker images
├── shared/
│   ├── logging.py        # Structured JSON logger with job_id correlation
│   ├── model_cache.py    # Persistent modal.Volume weight cache helpers
│   ├── storage.py        # Signed-URL / direct object storage upload helper
│   └── validation.py     # Bearer token auth & request bounds validation
└── workers/
    ├── image_generation.py
    └── video_generation.py
```

## Setup

1. Install the Modal CLI and authenticate:
   ```bash
   pip install -r gpu/requirements.txt
   modal setup
   ```
2. Create the shared auth secret in Modal (must match `MODAL_API_TOKEN` in BrandForge):
   ```bash
   modal secret create brandforge-modal-auth-staging MODAL_API_TOKEN="$(openssl rand -hex 32)"
   ```
3. Deploy workers:
   ```bash
   MODAL_ENVIRONMENT=staging python gpu/deploy.py
   ```
4. Copy the printed `.modal.run` endpoint URLs into BrandForge's `.env.local` (`MODAL_IMAGE_ENDPOINT_URL`, `MODAL_VIDEO_ENDPOINT_URL`) and set `MODAL_ENABLED=true`.
