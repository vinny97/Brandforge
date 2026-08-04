# Trigger.dev job offload

BrandForge queues work in Supabase (`generation_jobs`). By default a free Render
instance also ran an **embedded worker**, which often OOMs at ~512MB.

With Trigger.dev enabled, the web app only **inserts + dispatches** jobs.
Trigger runs the heavy work (creative generation, website scans, Riverflow,
business research, creative intelligence).

## Architecture

```
Next.js (Render free)
  → insert generation_jobs row (QUEUED)
  → tasks.trigger("process-generation-job", { jobId })

Trigger.dev cloud
  → claim job (claim_generation_job_by_id)
  → processClaimedGenerationJob(...)
  → complete / fail RPC

Safety net
  → schedules.task "drain-generation-queue" every minute
  → claims any leftover QUEUED rows
```

## One-time setup

1. Create a project at [cloud.trigger.dev](https://cloud.trigger.dev).
2. Copy the project ref (`proj_…`) and a **prod** secret key.
3. Apply the migration:

   ```bash
   # or run via your usual Supabase migration flow
   supabase/migrations/202608040100_claim_generation_job_by_id.sql
   ```

4. Set env on **Render** (web service):

   ```text
   FEATURE_TRIGGER_JOBS=true
   FEATURE_TRIGGER_DRAIN=true
   TRIGGER_SECRET_KEY=<from Trigger dashboard>
   TRIGGER_PROJECT_REF=proj_xxxx
   DISABLE_EMBEDDED_WORKER=true
   JOB_WORKER_ID=trigger-brandforge
   JOB_LOCK_MINUTES=15
   ```

5. Set the **same** Supabase + AI secrets on Trigger.dev (Environment Variables):

   - `NEXT_PUBLIC_SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `OPENAI_API_KEY` / `OPENROUTER_API_KEY` / Firecrawl / etc. (whatever jobs need)
   - `JOB_WORKER_ID`, `JOB_LOCK_MINUTES`
   - Feature flags used by job processors

6. Put `TRIGGER_PROJECT_REF` in local env and deploy tasks:

   ```bash
   # Local
   echo 'TRIGGER_PROJECT_REF=proj_xxxx' >> .env.local
   echo 'TRIGGER_SECRET_KEY=tr_dev_...' >> .env.local
   npm run trigger:dev

   # Production
   npm run trigger:deploy
   ```

7. Redeploy the Render web service so `DISABLE_EMBEDDED_WORKER=true` takes effect.

## Local development

```bash
# Terminal 1 — Next.js
npm run dev

# Terminal 2 — Trigger worker (required for jobs when embedded worker is off)
npm run trigger:dev
```

If you prefer the old all-in-one local worker:

```text
FEATURE_TRIGGER_JOBS=false
DISABLE_EMBEDDED_WORKER=false
npm run start   # or start:worker
```

## Verify

1. Trigger a content generation or website scan in the app.
2. In Trigger.dev dashboard, see a run for `process-generation-job`.
3. Render logs should **not** show `[BrandForge] embedded worker started` when disabled.
4. Job row in `generation_jobs` moves `QUEUED` → `PROCESSING` → `SUCCEEDED`.

## Rollback

```text
FEATURE_TRIGGER_JOBS=false
DISABLE_EMBEDDED_WORKER=false
```

Redeploy Render. The embedded worker will poll Supabase again.

## Memory impact

| Mode | Render processes | Typical free-tier fit |
|------|------------------|------------------------|
| Embedded worker | Next + worker | Often OOM |
| Trigger offload | Next only | Much safer |

Heavy peaks (image gen, Firecrawl, Fabric) run on Trigger’s machines, not Render free.
