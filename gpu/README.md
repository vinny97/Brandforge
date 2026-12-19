# Existing Modal GPU deployments

BrandForge calls the deployed `varinder/main` apps. `gpu/deploy.py` is disabled because the older worker prototypes in this directory are incomplete. Do not deploy those prototypes.

The Qwen Image endpoint is `https://varinder--brandforge-qwen-image-qwenimage-generate-http.us-east.modal.run`. It accepts `POST` with JSON `prompt`, `aspect_ratio` (`1:1`, `4:5`, `9:16`, `16:9`), and optional integer `seed`. It returns PNG bytes. This deployment runs `Qwen/Qwen-Image`; it is a separate catalog model from hosted Qwen Image 3.

Set these **server-side** variables in both the BrandForge web process and background worker:

```env
MODAL_ENABLED=true
MODAL_ENVIRONMENT=main
MODAL_TRANSPORT=http
MODAL_PROXY_TOKEN_ID=...
MODAL_PROXY_TOKEN_SECRET=...
MODAL_QWEN_IMAGE_URL=https://varinder--brandforge-qwen-image-qwenimage-generate-http.us-east.modal.run
MODAL_MAX_CONCURRENT_JOBS=3
MODAL_MAX_USER_JOBS=1
MODAL_REQUEST_TIMEOUT_MS=1200000
MODAL_ESTIMATED_GPU_COST_PER_SECOND=0.0015
```

The proxy token ID and secret are sent as `Modal-Key` and `Modal-Secret` headers. Standard `MODAL_TOKEN_ID` and `MODAL_TOKEN_SECRET` authenticate the optional Python SDK bridge only. Set `MODAL_TRANSPORT=sdk`, provide those SDK credentials, and package Python with Modal 1.7.1 to use the bridge. Do not use SDK credentials as HTTP Proxy credentials. All credentials stay on the backend; never use `NEXT_PUBLIC_` names.

Optional video URLs are `MODAL_LTX_VIDEO_URL`, `MODAL_WAN_I2V_URL`, and `MODAL_WAN_A14B_URL`. They must be set to verified existing endpoint URLs before each model becomes available. The A14B FP8 deployment has no HTTP `generate_http` method and stays unavailable in HTTP mode. Video requests need an image owned by the current brand. No new GPU apps are required.

Apply `supabase/migrations/202612190001_gpu_generation_jobs.sql` before enabling Modal. It adds the durable job table and the capacity claim function. Jobs in `UNKNOWN` state preserve their idempotency key; the reconciler resumes a known Modal result URL or SDK call ID without a second generation request. When there is no recoverable handle, staff must investigate the Modal logs before a new request is made. The cron route `/api/cron/ai-media-videos` and embedded worker run recovery; ensure at least one is scheduled. The returned image or video is saved in the existing asset bucket and appears in AI Media Studio history.

`MODAL_ENABLED=false` stops new GPU executions. Existing files remain in storage. Costs are planning estimates from wall time; final Modal billing is separate.

Automated tests mock Modal. A live generation consumes paid GPU time and requires approval. The database migration must be validated against PostgreSQL before rollout.
