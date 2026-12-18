#!/usr/bin/env bash
set -euo pipefail

# Deploy BrandForge background worker to Google Cloud Run + Cloud Tasks + Cloud Scheduler.
#
# Required environment variables:
#   GOOGLE_CLOUD_PROJECT       GCP project ID
#   CLOUD_RUN_WORKER_SECRET    Shared secret (min 20 chars) verified by the worker
#
# Optional overrides:
#   CLOUD_RUN_REGION           Default: europe-west1 (Tier 1 pricing, ~10-15ms from UK)
#   CLOUD_RUN_SERVICE          Default: brandforge-worker
#   CLOUD_TASKS_QUEUE          Default: brandforge-generation-jobs
#   CLOUD_RUN_MEMORY           Default: 4Gi
#   CLOUD_RUN_CPU              Default: 2
#   CLOUD_RUN_MAX_INSTANCES    Default: 4
#   CLOUD_RUN_CONCURRENCY      Default: 2
#   CLOUD_RUN_ENV_FILE         Optional YAML env file passed to --env-vars-file
#   CLOUD_RUN_ALLOW_UNAUTH     Default: true (protected by X-BrandForge-Worker-Token).
#                              Set to false to also enforce Cloud Run IAM / OIDC.

: "${GOOGLE_CLOUD_PROJECT:?Set GOOGLE_CLOUD_PROJECT before running this script.}"
: "${CLOUD_RUN_WORKER_SECRET:?Set CLOUD_RUN_WORKER_SECRET (min 20 chars) before running this script.}"

REGION="${CLOUD_RUN_REGION:-europe-west1}"
SERVICE="${CLOUD_RUN_SERVICE:-brandforge-worker}"
QUEUE="${CLOUD_TASKS_QUEUE:-brandforge-generation-jobs}"
MEMORY="${CLOUD_RUN_MEMORY:-4Gi}"
CPU="${CLOUD_RUN_CPU:-2}"
MAX_INSTANCES="${CLOUD_RUN_MAX_INSTANCES:-4}"
CONCURRENCY="${CLOUD_RUN_CONCURRENCY:-2}"
REPO_NAME="${ARTIFACT_REPO:-brandforge}"
IMAGE="${REGION}-docker.pkg.dev/${GOOGLE_CLOUD_PROJECT}/${REPO_NAME}/${SERVICE}:latest"
ALLOW_UNAUTH="${CLOUD_RUN_ALLOW_UNAUTH:-true}"

echo "==> Using project=${GOOGLE_CLOUD_PROJECT} region=${REGION} service=${SERVICE}"
gcloud config set project "${GOOGLE_CLOUD_PROJECT}" >/dev/null

echo "==> Enabling required Google Cloud APIs..."
gcloud services enable \
  run.googleapis.com \
  cloudtasks.googleapis.com \
  cloudscheduler.googleapis.com \
  cloudbuild.googleapis.com \
  artifactregistry.googleapis.com

echo "==> Ensuring Artifact Registry repository (${REPO_NAME}) exists..."
if ! gcloud artifacts repositories describe "${REPO_NAME}" --location="${REGION}" >/dev/null 2>&1; then
  gcloud artifacts repositories create "${REPO_NAME}" \
    --repository-format=docker \
    --location="${REGION}" \
    --description="BrandForge container images"
fi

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
    args: ["build", "-f", "Dockerfile.worker", "-t", "${IMAGE}", "."]
images:
  - "${IMAGE}"
EOF

echo "==> Building worker image with Cloud Build (${IMAGE})..."
gcloud builds submit \
  --region="${REGION}" \
  --config="${BUILD_CONFIG_FILE}" .

DEPLOY_ARGS=(
  run deploy "${SERVICE}"
  --image="${IMAGE}"
  --region="${REGION}"
  --platform=managed
  --cpu="${CPU}"
  --memory="${MEMORY}"
  --timeout=3600
  --min-instances=0
  --max-instances="${MAX_INSTANCES}"
  --concurrency="${CONCURRENCY}"
  --no-cpu-throttling
)

if [[ "${ALLOW_UNAUTH}" == "true" ]]; then
  DEPLOY_ARGS+=(--allow-unauthenticated)
else
  DEPLOY_ARGS+=(--no-allow-unauthenticated)
fi

if [[ -n "${CLOUD_RUN_ENV_FILE:-}" ]]; then
  MERGED_ENV_FILE="$(mktemp)"
  node --input-type=module - "${CLOUD_RUN_ENV_FILE}" "${MERGED_ENV_FILE}" \
    "GOOGLE_CLOUD_PROJECT=${GOOGLE_CLOUD_PROJECT}" \
    "CLOUD_RUN_WORKER_SECRET=${CLOUD_RUN_WORKER_SECRET}" \
    "JOB_LOCK_MINUTES=15" \
    "FEATURE_CLOUD_RUN_DRAIN=true" \
    "CLOUD_RUN_DRAIN_BATCH=3" <<'NODEEOF'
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
  DEPLOY_ARGS+=(--update-env-vars="GOOGLE_CLOUD_PROJECT=${GOOGLE_CLOUD_PROJECT},CLOUD_RUN_WORKER_SECRET=${CLOUD_RUN_WORKER_SECRET},JOB_LOCK_MINUTES=15,FEATURE_CLOUD_RUN_DRAIN=true,CLOUD_RUN_DRAIN_BATCH=3")
fi

echo "==> Deploying Cloud Run service ${SERVICE}..."
gcloud "${DEPLOY_ARGS[@]}"

WORKER_URL="$(gcloud run services describe "${SERVICE}" --region="${REGION}" --format='value(status.url)')"
echo "==> Cloud Run worker deployed: ${WORKER_URL}"

echo "==> Ensuring Cloud Tasks queue (${QUEUE}) exists..."
if gcloud tasks queues describe "${QUEUE}" --location="${REGION}" >/dev/null 2>&1; then
  gcloud tasks queues update "${QUEUE}" \
    --location="${REGION}" \
    --max-concurrent-dispatches=4 \
    --max-dispatches-per-second=5 \
    --max-attempts=5 \
    --min-backoff=10s \
    --max-backoff=300s
else
  gcloud tasks queues create "${QUEUE}" \
    --location="${REGION}" \
    --max-concurrent-dispatches=4 \
    --max-dispatches-per-second=5 \
    --max-attempts=5 \
    --min-backoff=10s \
    --max-backoff=300s
fi

SCHEDULER_JOB="${SERVICE}-drain"
echo "==> Ensuring Cloud Scheduler 5-minute safety-net drain (${SCHEDULER_JOB}) exists..."
SCHEDULER_ARGS=(
  --location="${REGION}"
  --schedule="*/5 * * * *"
  --uri="${WORKER_URL}/workers/drain-generation-queue"
  --http-method=POST
  --headers="Content-Type=application/json,X-BrandForge-Worker-Token=${CLOUD_RUN_WORKER_SECRET}"
  --message-body='{"maxJobs":3}'
  --attempt-deadline=600s
)

if gcloud scheduler jobs describe "${SCHEDULER_JOB}" --location="${REGION}" >/dev/null 2>&1; then
  gcloud scheduler jobs update http "${SCHEDULER_JOB}" "${SCHEDULER_ARGS[@]}"
else
  gcloud scheduler jobs create http "${SCHEDULER_JOB}" "${SCHEDULER_ARGS[@]}"
fi

cat <<SUMMARY

Done! Configure these environment variables on your BrandForge web app (Render / Cloud Run):

  DISABLE_EMBEDDED_WORKER=true
  FEATURE_CLOUD_RUN_JOBS=true
  GOOGLE_CLOUD_PROJECT=${GOOGLE_CLOUD_PROJECT}
  CLOUD_TASKS_LOCATION=${REGION}
  CLOUD_TASKS_QUEUE=${QUEUE}
  CLOUD_RUN_WORKER_URL=${WORKER_URL}
  CLOUD_RUN_WORKER_SECRET=<same secret>
  GOOGLE_CLOUD_SERVICE_ACCOUNT_JSON=<service account JSON with roles/cloudtasks.enqueuer>

Also make sure your Cloud Run worker service has your Supabase + AI env vars
(NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, OPENAI_API_KEY, GOOGLE_API_KEY,
OPENROUTER_API_KEY, FIRECRAWL_API_KEY, etc.) via --env-vars-file or Cloud Run Secrets.
SUMMARY
