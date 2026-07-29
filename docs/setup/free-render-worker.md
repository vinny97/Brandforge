# Free Render generation and Autopilot

BrandForge runs Next.js and one durable generation worker inside the same free
Render web service. Supabase stores every job, so a restart cannot lose queued
work.

## Render

Use these commands on the existing web service:

- Build command: `npm ci && npm run build`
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
