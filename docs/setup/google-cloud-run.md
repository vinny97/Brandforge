# Running BrandForge on Google Cloud Run (Web + Worker)

This guide covers running **both** the BrandForge Next.js web app
(`brandforge-web`) and the background worker (`brandforge-worker`) on
**Google Cloud Run** in **"sleep when quiet"** mode (`min-instances=0`).

## Architecture

```
Users / brand-forge.co.uk
  → Cloud Run: brandforge-web (Next.js standalone, 1 vCPU / 1 GiB, min=0, max=10)
      → Supabase (Postgres, Auth, brandforge-assets Storage)
      → Google Cloud Tasks (keyless IAM auth via Cloud Run service account)

Google Cloud Tasks (europe-west1, concurrency=4, auto backoff)
  → Cloud Run: brandforge-worker (Node 22 + Playwright Chromium + fonts, 2 vCPU / 4 GiB, min=0, max=4)
      → claim_generation_job_by_id → processClaimedGenerationJob → Supabase

Google Cloud Scheduler (3 free cron jobs)
  → Every 5 min:  POST brandforge-worker/workers/drain-generation-queue
  → Every 5 min:  POST brandforge-web/api/cron/publish
  → Daily 06:00:  POST brandforge-web/api/cron/autopilot
```

Because **both** services run on Google Cloud Run, `brandforge-web` uses its
attached Google IAM service account (`brandforge-web-runner`) to enqueue Cloud
Tasks automatically — **no service account JSON key file is needed**.

---

## Step 1: Claim your free credits & set a budget alert

1. Claim your **\$10/month Google AI Pro** Google Cloud credits by activating
   your profile at https://developers.google.com/program (using the primary
   personal Google Account holding Google AI Pro) and linking your GCP Billing
   Account.
2. In **Google Cloud Console → Billing → Budgets & alerts**, create a monthly
   alert (e.g. **£10** and **£25**) so you're always notified before spending
   above your free tier + credits.

---

## Step 2: Prepare your secret env file (do not commit)

Create a local file `cloud-run.env.yaml` (ignored by `.dockerignore`; do not
commit it to git) with your production environment variables from Render:

```yaml
NEXT_PUBLIC_SUPABASE_URL: "https://your-project.supabase.co"
NEXT_PUBLIC_SUPABASE_ANON_KEY: "your-anon-key"
SUPABASE_SERVICE_ROLE_KEY: "your-service-role-key"
APP_URL: "https://brand-forge.co.uk"
NEXT_PUBLIC_APP_URL: "https://brand-forge.co.uk"
CRON_SECRET: "your-cron-secret-min-20-chars"
ENCRYPTION_KEY: "your-encryption-key"
STRIPE_SECRET_KEY: "sk_live_..."
STRIPE_WEBHOOK_SECRET: "whsec_..."
OPENAI_API_KEY: "sk-..."
GOOGLE_API_KEY: "..."
GOOGLE_CLOUD_PROJECT: "your-gcp-project-id"
GOOGLE_CLOUD_LOCATION: "global"
OPENROUTER_API_KEY: "..."
FIRECRAWL_API_KEY: "..."
COMPOSIO_API_KEY: "..."
RESEND_API_KEY: "..."
INTERNAL_ADMIN_EMAILS: "info@brand-forge.co.uk"
FEATURE_CONTEXT_HUB: "true"
FEATURE_OPPORTUNITY_ENGINE_V1: "true"
FEATURE_WEBSITE_INTELLIGENCE_V1: "true"
FEATURE_BRAND_KNOWLEDGE_V2: "true"
FEATURE_FIRECRAWL_BUSINESS_SCAN: "true"
FEATURE_POST_REGISTRATION_ONBOARDING: "true"
FEATURE_FAST_DEEP_BUSINESS_SCAN: "true"
FEATURE_RIVERFLOW_PROVIDER: "true"
```

---

## Step 3: Deploy Worker + Web to Google Cloud Run

Run from your local machine after `gcloud auth login`:

```bash
export GOOGLE_CLOUD_PROJECT="your-gcp-project-id"
export CLOUD_RUN_WORKER_SECRET="$(openssl rand -hex 32)"
export NEXT_PUBLIC_SUPABASE_URL="https://your-project.supabase.co"
export NEXT_PUBLIC_SUPABASE_ANON_KEY="your-anon-key"
export CRON_SECRET="your-cron-secret-min-20-chars"

# Deploy worker first, then web (both default to europe-west1, min-instances=0)
CLOUD_RUN_ENV_FILE=./cloud-run.env.yaml \
CLOUD_RUN_WEB_ENV_FILE=./cloud-run.env.yaml \
  npm run deploy:cloud-run
```

Save your generated `CLOUD_RUN_WORKER_SECRET` in a password manager so future
deploys reuse the same secret.

---

## Step 4: Cut over `brand-forge.co.uk` from Render

1. Verify `https://<your-web-url>/api/health` returns `{"status":"healthy",...}`
   and run a quick onboarding scan to confirm jobs execute on `brandforge-worker`.
2. In **Google Cloud Console → Cloud Run → Domain Mappings** (region
   `europe-west1`), map `brand-forge.co.uk` and `www.brand-forge.co.uk` to
   `brandforge-web` and update your DNS records (or proxy through Cloudflare).
3. Confirm your external redirect/webhook URLs point to `https://brand-forge.co.uk`:
   - **Stripe:** `https://brand-forge.co.uk/api/stripe/webhook`
   - **Supabase Auth:** Site URL & Redirect URLs (`https://brand-forge.co.uk/**`)
   - **Social OAuth / Composio:** callback URLs
4. Suspend or delete your old Render service once live traffic is verified.

---

## Switching to "Always Warm" later (optional)

When you're running ads or want zero cold-start delay on the web app, flip one
setting (keep the worker at `0`):

```bash
gcloud run services update brandforge-web \
  --region=europe-west1 \
  --min-instances=1
```

To switch back to sleep-when-quiet:

```bash
gcloud run services update brandforge-web \
  --region=europe-west1 \
  --min-instances=0
```
