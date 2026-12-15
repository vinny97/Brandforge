# Free Render generation and Autopilot

BrandForge runs Next.js and one durable generation worker inside the same free
Render web service. Supabase stores every job, so a restart cannot lose queued
work.

## Memory (512MB free plan)

Render free (and Starter) instances have **~512MB RAM**. BrandForge starts two
Node processes (web + embedded worker). That is enough to OOM if heaps are
uncapped or cold-start peaks stack.

Hardening already in repo:

- Build: `NODE_OPTIONS=--max-old-space-size=400`
- Runtime heap cap: `BRANDFORGE_NODE_HEAP_MB=200` (each process)
- Worker delayed start: `BRANDFORGE_WORKER_START_DELAY_MS=15000`
- `JOB_CONCURRENCY=1`

If you still see **“Ran out of memory (used over 512MB)”**:

1. **Preferred:** offload jobs to Google Cloud Run + Cloud Tasks — see [google-cloud-run-worker.md](./google-cloud-run-worker.md).
   Set `FEATURE_CLOUD_RUN_JOBS=true`, `DISABLE_EMBEDDED_WORKER=true`, and deploy the worker with `npm run deploy:cloud-run-worker`.
2. Confirm heap env vars above are set on the Render service (not only in `render.yaml` blueprint).
3. Temporarily set `DISABLE_EMBEDDED_WORKER=true` to prove web-only fits.
4. Avoid heavy one-shot jobs on free while other traffic is active.
5. Real fix for production load without Cloud Run offload: upgrade to **Standard (2GB)**.

Free and Starter are both 512MB — upgrading free→Starter does **not** buy RAM.

## Render

Use these commands on the existing web service:

- Build command: `NODE_OPTIONS=--max-old-space-size=400 npm ci && NODE_OPTIONS=--max-old-space-size=400 npm run build`
- Start command: `npm run start`
- Health check path: `/api/health`

Add these environment values:

```text
CRON_SECRET=<a random value at least 20 characters long>
DISABLE_EMBEDDED_WORKER=false
JOB_WORKER_ID=brandforge-web-embedded
JOB_CONCURRENCY=1
JOB_POLL_MS=2000
JOB_LOCK_MINUTES=10
BRANDFORGE_NODE_HEAP_MB=200
BRANDFORGE_WORKER_START_DELAY_MS=15000
NODE_OPTIONS=--max-old-space-size=200
SUPABASE_ASSET_BUCKET=brandforge-assets
OPENAI_TEXT_MODEL=gpt-4.1-mini
OPENAI_IMAGE_MODEL=gpt-image-2
OPENAI_QA_MODEL=gpt-4.1-mini
```

The existing Supabase and OpenAI variables must remain on this same service.
Delete or suspend any separately configured `brandforge-worker`; it is not
required.

After deployment, Render logs should contain both:

```text
[BrandForge] web started
[BrandForge] embedded worker started
```

## Supabase Cron

Free Render services sleep when idle. Supabase Cron makes an authenticated HTTP
request that wakes the service for Autopilot planning and scheduled publishing.

1. Open Supabase Vault.
2. Store `brandforge_app_url` with the production URL and no trailing slash.
3. Store `brandforge_cron_secret` with the exact Render `CRON_SECRET`.
4. Open the SQL Editor and run `supabase/free-render-cron.sql`.
5. Open Integrations → Cron and confirm both jobs are active.

`brandforge-autopilot-daily` runs at 06:00 UTC. It keeps every Autopilot
workspace topped up to its configured `posts_per_week` using the selected
schedule days. The same background run refreshes the brand-aware idea shelf
shown on Home without debiting customer credits. `brandforge-publish-due`
checks scheduled posts every five minutes.

The planner is idempotent by brand and publishing date. Repeated cron requests
repair missing jobs but do not duplicate posts.

## Verification

Make an authenticated request from a trusted terminal:

```text
POST https://brandforge-q23p.onrender.com/api/cron/autopilot
Authorization: Bearer <CRON_SECRET>
```

The response reports the number of workspaces checked and posts created. Never
put `CRON_SECRET` in browser code or a public URL.
