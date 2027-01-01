#!/usr/bin/env bash
set -euo pipefail

# Deploy BrandForge Next.js web app to Google Cloud Run ("sleep when quiet", min-instances=0).
#
# Required environment variables:
#   GOOGLE_CLOUD_PROJECT            GCP project ID
#   NEXT_PUBLIC_SUPABASE_URL        Supabase project URL (baked into browser bundle)
#   NEXT_PUBLIC_SUPABASE_ANON_KEY   Supabase anon key (baked into browser bundle)
#   CLOUD_RUN_WORKER_SECRET         Shared secret matching brandforge-worker
#
# Optional overrides:
#   CLOUD_RUN_REGION                Default: europe-west1 (Tier 1 pricing, ~10-15ms from UK)
#   CLOUD_RUN_WEB_SERVICE           Default: brandforge-web
#   CLOUD_RUN_WORKER_SERVICE        Default: brandforge-worker (auto-discovers worker URL)
#   CLOUD_RUN_WORKER_URL            Explicit worker URL (auto-discovered if omitted)
#   CLOUD_TASKS_QUEUE               Default: brandforge-generation-jobs
#   CLOUD_RUN_WEB_MEMORY            Default: 1Gi
#   CLOUD_RUN_WEB_CPU               Default: 1
#   CLOUD_RUN_WEB_MIN_INSTANCES     Default: 0 ("sleep when quiet"; set 1 for always warm)
#   CLOUD_RUN_WEB_MAX_INSTANCES     Default: 10
#   CLOUD_RUN_WEB_CONCURRENCY       Default: 80
#   CLOUD_RUN_WEB_ENV_FILE          Optional YAML env file passed to --env-vars-file
#   NEXT_PUBLIC_APP_URL             Default: https://brand-forge.co.uk
#   NEXT_PUBLIC_DEMO_MODE           Default: false
#   NEXT_PUBLIC_UMAMI_SCRIPT_URL    Optional analytics script URL
#   NEXT_PUBLIC_UMAMI_WEBSITE_ID    Optional analytics website ID
#   CRON_SECRET                     Optional: if set, creates Cloud Scheduler cron jobs for
#                                   /api/cron/publish (5m), /api/cron/autopilot (06:00 UTC),
#                                   and /api/cron/instagram-harvest (daily 04:30 UTC)

: "${GOOGLE_CLOUD_PROJECT:?Set GOOGLE_CLOUD_PROJECT before running this script.}"
: "${NEXT_PUBLIC_SUPABASE_URL:?Set NEXT_PUBLIC_SUPABASE_URL before running this script.}"
: "${NEXT_PUBLIC_SUPABASE_ANON_KEY:?Set NEXT_PUBLIC_SUPABASE_ANON_KEY before running this script.}"
: "${CLOUD_RUN_WORKER_SECRET:?Set CLOUD_RUN_WORKER_SECRET (min 20 chars) before running this script.}"

REGION="${CLOUD_RUN_REGION:-europe-west1}"
SERVICE="${CLOUD_RUN_WEB_SERVICE:-brandforge-web}"
WORKER_SERVICE="${CLOUD_RUN_WORKER_SERVICE:-brandforge-worker}"
QUEUE="${CLOUD_TASKS_QUEUE:-brandforge-generation-jobs}"
MEMORY="${CLOUD_RUN_WEB_MEMORY:-1Gi}"
CPU="${CLOUD_RUN_WEB_CPU:-1}"
MIN_INSTANCES="${CLOUD_RUN_WEB_MIN_INSTANCES:-0}"
MAX_INSTANCES="${CLOUD_RUN_WEB_MAX_INSTANCES:-10}"
CONCURRENCY="${CLOUD_RUN_WEB_CONCURRENCY:-80}"
REPO_NAME="${ARTIFACT_REPO:-brandforge}"
IMAGE="${REGION}-docker.pkg.dev/${GOOGLE_CLOUD_PROJECT}/${REPO_NAME}/${SERVICE}:latest"

PUBLIC_APP_URL="${NEXT_PUBLIC_APP_URL:-https://brand-forge.co.uk}"
PUBLIC_DEMO_MODE="${NEXT_PUBLIC_DEMO_MODE:-false}"
PUBLIC_UMAMI_URL="${NEXT_PUBLIC_UMAMI_SCRIPT_URL:-}"
PUBLIC_UMAMI_ID="${NEXT_PUBLIC_UMAMI_WEBSITE_ID:-}"

echo "==> Using project=${GOOGLE_CLOUD_PROJECT} region=${REGION} service=${SERVICE} (min-instances=${MIN_INSTANCES})"
gcloud config set project "${GOOGLE_CLOUD_PROJECT}" >/dev/null

echo "==> Enabling required Google Cloud APIs..."
gcloud services enable \
  run.googleapis.com \
  cloudtasks.googleapis.com \
  cloudscheduler.googleapis.com \
  cloudbuild.googleapis.com \
  artifactregistry.googleapis.com \
  iam.googleapis.com

echo "==> Ensuring Artifact Registry repository (${REPO_NAME}) exists..."
if ! gcloud artifacts repositories describe "${REPO_NAME}" --location="${REGION}" >/dev/null 2>&1; then
  gcloud artifacts repositories create "${REPO_NAME}" \
    --repository-format=docker \
    --location="${REGION}" \
    --description="BrandForge container images"
fi

# Dedicated service account for brandforge-web so it can enqueue Cloud Tasks
# automatically via GCP Metadata Server without needing a JSON key file.
WEB_SA_NAME="brandforge-web-runner"
WEB_SA_EMAIL="${WEB_SA_NAME}@${GOOGLE_CLOUD_PROJECT}.iam.gserviceaccount.com"
echo "==> Ensuring runtime service account (${WEB_SA_EMAIL}) has Cloud Tasks enqueuer role..."
if ! gcloud iam service-accounts describe "${WEB_SA_EMAIL}" >/dev/null 2>&1; then
  gcloud iam service-accounts create "${WEB_SA_NAME}" \
    --display-name="BrandForge Cloud Run Web Runner"
fi
gcloud projects add-iam-policy-binding "${GOOGLE_CLOUD_PROJECT}" \
  --member="serviceAccount:${WEB_SA_EMAIL}" \
  --role="roles/cloudtasks.enqueuer" \
  --quiet >/dev/null

WORKER_URL="${CLOUD_RUN_WORKER_URL:-}"
if [[ -z "${WORKER_URL}" ]]; then
  WORKER_URL="$(gcloud run services describe "${WORKER_SERVICE}" --region="${REGION}" --format='value(status.url)' 2>/dev/null || true)"
fi
if [[ -z "${WORKER_URL}" ]]; then
  echo "ERROR: Could not find Cloud Run worker service '${WORKER_SERVICE}' in ${REGION}." >&2
  echo "Deploy the worker first (npm run deploy:cloud-run-worker) or set CLOUD_RUN_WORKER_URL." >&2
  exit 1
fi
echo "==> Linking web service to worker: ${WORKER_URL}"

BUILD_CONFIG_FILE="$(mktemp --suffix=.yaml)"
MERGED_ENV_FILE=""
cleanup() {
  if [[ -n "${BUILD_CONFIG_FILE}" && -f "${BUILD_CONFIG_FILE}" ]]; then
    rm -f "${BUILD_CONFIG_FILE}"
  fi
  if [[ -n "${MERGED_ENV_FILE}" && -f "${MERGED_ENV_FILE}" ]]; then
    rm -f "${MERGED_ENV_FILE}"
  fi
}
trap cleanup EXIT

cat > "${BUILD_CONFIG_FILE}" <<EOF
steps:
  - name: "gcr.io/cloud-builders/docker"
    args:
      - "build"
      - "-f"
      - "Dockerfile"
      - "--build-arg"
      - "NEXT_PUBLIC_SUPABASE_URL=${NEXT_PUBLIC_SUPABASE_URL}"
      - "--build-arg"
      - "NEXT_PUBLIC_SUPABASE_ANON_KEY=${NEXT_PUBLIC_SUPABASE_ANON_KEY}"
      - "--build-arg"
      - "NEXT_PUBLIC_APP_URL=${PUBLIC_APP_URL}"
      - "--build-arg"
      - "NEXT_PUBLIC_DEMO_MODE=${PUBLIC_DEMO_MODE}"
      - "--build-arg"
      - "NEXT_PUBLIC_UMAMI_SCRIPT_URL=${PUBLIC_UMAMI_URL}"
      - "--build-arg"
      - "NEXT_PUBLIC_UMAMI_WEBSITE_ID=${PUBLIC_UMAMI_ID}"
      - "-t"
      - "${IMAGE}"
      - "."
images:
  - "${IMAGE}"
EOF

echo "==> Building standalone Next.js web image with Cloud Build (${IMAGE})..."
gcloud builds submit \
  --region="${REGION}" \
  --config="${BUILD_CONFIG_FILE}" .

DEPLOY_ARGS=(
  run deploy "${SERVICE}"
  --image="${IMAGE}"
  --region="${REGION}"
  --platform=managed
  --service-account="${WEB_SA_EMAIL}"
  --cpu="${CPU}"
  --memory="${MEMORY}"
  --timeout=300
  --min-instances="${MIN_INSTANCES}"
  --max-instances="${MAX_INSTANCES}"
  --concurrency="${CONCURRENCY}"
  --cpu-throttling
  --allow-unauthenticated
)

if [[ -n "${CLOUD_RUN_WEB_ENV_FILE:-}" ]]; then
  MERGED_ENV_FILE="$(mktemp)"
  node --input-type=module - "${CLOUD_RUN_WEB_ENV_FILE}" "${MERGED_ENV_FILE}" \
    "DISABLE_EMBEDDED_WORKER=true" \
    "FEATURE_CLOUD_RUN_JOBS=true" \
    "GOOGLE_CLOUD_PROJECT=${GOOGLE_CLOUD_PROJECT}" \
    "CLOUD_TASKS_LOCATION=${REGION}" \
    "CLOUD_TASKS_QUEUE=${QUEUE}" \
    "CLOUD_RUN_WORKER_URL=${WORKER_URL}" \
    "CLOUD_RUN_WORKER_SECRET=${CLOUD_RUN_WORKER_SECRET}" \
    "NEXT_PUBLIC_SUPABASE_URL=${NEXT_PUBLIC_SUPABASE_URL}" \
    "NEXT_PUBLIC_SUPABASE_ANON_KEY=${NEXT_PUBLIC_SUPABASE_ANON_KEY}" \
    "NEXT_PUBLIC_APP_URL=${PUBLIC_APP_URL}" <<'NODEEOF'
import { readFileSync, writeFileSync } from "node:fs";
const [src, dst, ...overrides] = process.argv.slice(2);
const lines = readFileSync(src, "utf8").split(/\r?\n/);
const overrideMap = new Map(overrides.map((kv) => {
  const i = kv.indexOf("=");
  return [kv.slice(0, i), kv.slice(i + 1)];
}));
const kept = lines.filter((line) => {
  const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*:/);
  return !(m && overrideMap.has(m[1]));
});
for (const [k, v] of overrideMap.entries()) {
  kept.push(`${k}: ${JSON.stringify(v)}`);
}
writeFileSync(dst, kept.filter((l) => l.trim().length > 0).join("\n") + "\n", { mode: 0o600 });
NODEEOF
  DEPLOY_ARGS+=(--env-vars-file="${MERGED_ENV_FILE}")
else
  DEPLOY_ARGS+=(--update-env-vars="DISABLE_EMBEDDED_WORKER=true,FEATURE_CLOUD_RUN_JOBS=true,GOOGLE_CLOUD_PROJECT=${GOOGLE_CLOUD_PROJECT},CLOUD_TASKS_LOCATION=${REGION},CLOUD_TASKS_QUEUE=${QUEUE},CLOUD_RUN_WORKER_URL=${WORKER_URL},CLOUD_RUN_WORKER_SECRET=${CLOUD_RUN_WORKER_SECRET},NEXT_PUBLIC_SUPABASE_URL=${NEXT_PUBLIC_SUPABASE_URL},NEXT_PUBLIC_SUPABASE_ANON_KEY=${NEXT_PUBLIC_SUPABASE_ANON_KEY},NEXT_PUBLIC_APP_URL=${PUBLIC_APP_URL}")
fi

echo "==> Deploying Cloud Run web service ${SERVICE}..."
gcloud "${DEPLOY_ARGS[@]}"

WEB_URL="$(gcloud run services describe "${SERVICE}" --region="${REGION}" --format='value(status.url)')"
echo "==> Cloud Run web service deployed: ${WEB_URL}"

if [[ -n "${CRON_SECRET:-}" ]]; then
  PUBLISH_JOB="${SERVICE}-publish-due"
  AUTOPILOT_JOB="${SERVICE}-autopilot-daily"

  echo "==> Ensuring Cloud Scheduler job (${PUBLISH_JOB}, every 5 min)..."
  PUBLISH_ARGS=(
    --location="${REGION}"
    --schedule="*/5 * * * *"
    --uri="${WEB_URL}/api/cron/publish"
    --http-method=POST
    --headers="Authorization=Bearer ${CRON_SECRET}"
    --attempt-deadline=180s
  )
  if gcloud scheduler jobs describe "${PUBLISH_JOB}" --location="${REGION}" >/dev/null 2>&1; then
    gcloud scheduler jobs update http "${PUBLISH_JOB}" "${PUBLISH_ARGS[@]}"
  else
    gcloud scheduler jobs create http "${PUBLISH_JOB}" "${PUBLISH_ARGS[@]}"
  fi

  echo "==> Ensuring Cloud Scheduler job (${AUTOPILOT_JOB}, daily 06:00 UTC)..."
  AUTOPILOT_ARGS=(
    --location="${REGION}"
    --schedule="0 6 * * *"
    --time-zone="Etc/UTC"
    --uri="${WEB_URL}/api/cron/autopilot"
    --http-method=POST
    --headers="Authorization=Bearer ${CRON_SECRET}"
    --attempt-deadline=300s
  )
  if gcloud scheduler jobs describe "${AUTOPILOT_JOB}" --location="${REGION}" >/dev/null 2>&1; then
    gcloud scheduler jobs update http "${AUTOPILOT_JOB}" "${AUTOPILOT_ARGS[@]}"
  else
    gcloud scheduler jobs create http "${AUTOPILOT_JOB}" "${AUTOPILOT_ARGS[@]}"
  fi

  INSTAGRAM_JOB="${SERVICE}-instagram-harvest"
  echo "==> Ensuring Cloud Scheduler job (${INSTAGRAM_JOB}, daily 04:30 UTC)..."
  INSTAGRAM_ARGS=(
    --location="${REGION}"
    --schedule="30 4 * * *"
    --time-zone="Etc/UTC"
    --uri="${WEB_URL}/api/cron/instagram-harvest"
    --http-method=POST
    --headers="Authorization=Bearer ${CRON_SECRET}"
    --attempt-deadline=1800s
  )
  if gcloud scheduler jobs describe "${INSTAGRAM_JOB}" --location="${REGION}" >/dev/null 2>&1; then
    gcloud scheduler jobs update http "${INSTAGRAM_JOB}" "${INSTAGRAM_ARGS[@]}"
  else
    gcloud scheduler jobs create http "${INSTAGRAM_JOB}" "${INSTAGRAM_ARGS[@]}"
  fi
fi

cat <<SUMMARY

Done! BrandForge web is live on Google Cloud Run (sleep-when-quiet, min-instances=${MIN_INSTANCES}):
  Web URL:    ${WEB_URL}
  Worker URL: ${WORKER_URL}

Next steps to finish cutting over from Render:
  1. Test ${WEB_URL}/api/health and sign in / run a scan.
  2. Map your custom domain (brand-forge.co.uk) in Cloud Run Domain Mappings
     (region ${REGION}) or point Cloudflare DNS to the Cloud Run endpoint.
  3. Update APP_URL and NEXT_PUBLIC_APP_URL to https://brand-forge.co.uk and
     verify Stripe / Supabase Auth / OAuth redirect URLs point to https://brand-forge.co.uk.
  4. Once verified, suspend or delete the old Render service.
SUMMARY
