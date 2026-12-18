# Google Cloud Run + Cloud Tasks worker offload

BrandForge queues background work in Supabase (`generation_jobs`). Offloading
heavy jobs (website scans, Playwright HTML creative rendering, Riverflow image
generation, business research, creative intelligence) to **Google Cloud Run**
keeps the web app lean and scales compute to zero when idle.

## Architecture

```
BrandForge Web (Render / Cloudflare / Cloud Run)
  → insert generation_jobs row (QUEUED)
  → enqueue Google Cloud Task (REST v2, zero gRPC deps)

Google Cloud Tasks (europe-west1)
  → POST /workers/process-generation-job (max 4 concurrent, auto backoff)

Google Cloud Run Worker (Node 22 + Playwright Chromium + variable fonts)
  → claim job (claim_generation_job_by_id)
  → processClaimedGenerationJob(...)
  → complete / fail RPC (returns 503 if re-queued so Cloud Tasks retries)

Google Cloud Scheduler (safety net, every 5 minutes)
  → POST /workers/drain-generation-queue
  → claims any leftover QUEUED rows
```

## One-time GCP setup

1. Install and authenticate the Google Cloud CLI:

   ```bash
   gcloud auth login
   ```

2. Create a strong shared worker secret (keep it in your password manager):

   ```bash
   export CLOUD_RUN_WORKER_SECRET="$(openssl rand -hex 32)"
   export GOOGLE_CLOUD_PROJECT="your-gcp-project-id"
   ```

3. Prepare an env file (do **not** commit it) with the Supabase & AI secrets the
   worker needs (`NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`,
   `GOOGLE_API_KEY`, `OPENAI_API_KEY`, `OPENROUTER_API_KEY`, `FIRECRAWL_API_KEY`,
   feature flags, etc.), then deploy:

   ```bash
   CLOUD_RUN_ENV_FILE=./cloud-run-worker.env.yaml \
     bash scripts/deploy-cloud-run-worker.sh
   ```

   This creates:
   - Artifact Registry repo + Cloud Build Docker image (`Dockerfile.worker`)
   - Cloud Run service `brandforge-worker` in `europe-west1` (Tier 1 pricing,
     2 vCPU / 4 GiB RAM, `min-instances=0`, `max-instances=4`, 60-min timeout)
   - Cloud Tasks queue `brandforge-generation-jobs` (concurrency 4, 5 retries)
   - Cloud Scheduler job `brandforge-worker-drain` (every 5 minutes)

4. Create a minimal service account so your web app (when hosted outside GCP,
   e.g. on Render) can enqueue Cloud Tasks:

   ```bash
   gcloud iam service-accounts create brandforge-task-enqueuer \
     --display-name="BrandForge Cloud Tasks Enqueuer"

   gcloud projects add-iam-policy-binding "$GOOGLE_CLOUD_PROJECT" \
     --member="serviceAccount:brandforge-task-enqueuer@${GOOGLE_CLOUD_PROJECT}.iam.gserviceaccount.com" \
     --role="roles/cloudtasks.enqueuer"

   gcloud iam service-accounts keys create /tmp/brandforge-tasks-sa.json \
     --iam-account="brandforge-task-enqueuer@${GOOGLE_CLOUD_PROJECT}.iam.gserviceaccount.com"
   ```

   *(If your web app also runs on Google Cloud Run, skip key creation — the client
   automatically uses Cloud Run's built-in Metadata Server token.)*

5. Set these env vars on your **web app** (e.g. Render):

   ```text
   DISABLE_EMBEDDED_WORKER=true
   FEATURE_CLOUD_RUN_JOBS=true
   GOOGLE_CLOUD_PROJECT=<your-gcp-project-id>
   CLOUD_TASKS_LOCATION=europe-west1
   CLOUD_TASKS_QUEUE=brandforge-generation-jobs
   CLOUD_RUN_WORKER_URL=https://brandforge-worker-<hash>-ew.a.run.app
   CLOUD_RUN_WORKER_SECRET=<same 64-char secret>
   GOOGLE_CLOUD_SERVICE_ACCOUNT_JSON=<raw JSON or base64 of /tmp/brandforge-tasks-sa.json>
   ```

   Optional private Cloud Run IAM locking: if you deploy with
   `CLOUD_RUN_ALLOW_UNAUTH=false`, also grant `roles/run.invoker` to the OIDC
   service account and set `CLOUD_TASKS_OIDC_SERVICE_ACCOUNT_EMAIL`.

## Local development

Run the Cloud Run HTTP worker locally without needing GCP credentials:

```bash
# Terminal 1 — Next.js web app (.env.local)
# FEATURE_CLOUD_RUN_JOBS=true
# CLOUD_RUN_DIRECT_DISPATCH=true
# CLOUD_RUN_WORKER_URL=http://127.0.0.1:8080
# CLOUD_RUN_WORKER_SECRET=dev-worker-secret-at-least-20-chars
npm run dev

# Terminal 2 — Cloud Run HTTP worker
npm run dev:cloud-run-worker
```

Or use the classic polling worker:

```bash
FEATURE_CLOUD_RUN_JOBS=false npm run dev:worker
```

## Cost guardrails

- Keep `CLOUD_RUN_REGION=europe-west1` (Belgium) or `europe-west4` (Netherlands)
  for **Tier 1** pricing (~40% cheaper than `europe-west2` London).
- Keep `min-instances=0` and `max-instances=4`.
- Keep the safety-net drain schedule at every 5–10 minutes (`*/5 * * * *`).
- Add a GCP Billing Budget Alert (e.g. £10 / £25) in Google Cloud Console.

## Rollback to embedded worker

```text
FEATURE_CLOUD_RUN_JOBS=false
DISABLE_EMBEDDED_WORKER=false
```
