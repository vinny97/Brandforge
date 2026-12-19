import { reconcileGpuJobs } from "../lib/gpu/service";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import {
  claimNextGenerationJob,
} from "../lib/jobs/claim-generation-job";
import { processClaimedGenerationJob } from "../lib/jobs/process-generation-job";

const environmentSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(20),
  JOB_WORKER_ID: z.string().min(2).default(`brandforge-${process.pid}`),
  JOB_CONCURRENCY: z.coerce.number().int().min(1).max(8).default(2),
  JOB_POLL_MS: z.coerce.number().int().min(250).max(30_000).default(2_000),
  JOB_LOCK_MINUTES: z.coerce.number().int().min(1).max(60).default(10),
});

const environment = environmentSchema.parse(process.env);
const database = createClient(
  environment.NEXT_PUBLIC_SUPABASE_URL,
  environment.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { autoRefreshToken: false, persistSession: false } },
);

let stopping = false;
let active = 0;

const delay = (milliseconds: number) =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

async function recordWorkerHeartbeat(status = "ACTIVE") {
  const { error } = await database.from("worker_heartbeats").upsert({
    worker_id: environment.JOB_WORKER_ID,
    worker_type: "BRANDFORGE_GENERATION",
    status,
    current_jobs: active,
    heartbeat_at: new Date().toISOString(),
    metadata: { pid: process.pid, concurrency: environment.JOB_CONCURRENCY },
  });
  if (error)
    console.error("Worker heartbeat failed", { message: error.message });
}

async function processJob(job: Awaited<ReturnType<typeof claimNextGenerationJob>>) {
  if (!job) return;
  active += 1;
  await recordWorkerHeartbeat();
  try {
    await processClaimedGenerationJob({
      job,
      database,
      workerId: environment.JOB_WORKER_ID,
    });
  } finally {
    active -= 1;
    await recordWorkerHeartbeat();
  }
}

async function workerLoop() {
  let reconciling = false;
  const reconcile = setInterval(() => {
    if (reconciling || process.env.MODAL_ENABLED !== "true") return;
    reconciling = true;
    void reconcileGpuJobs().catch(error => console.error("GPU reconciliation failed", error)).finally(() => { reconciling = false; });
  }, 60_000);
  reconcile.unref();
  await recordWorkerHeartbeat();
  while (!stopping) {
    try {
      while (!stopping && active < environment.JOB_CONCURRENCY) {
        const job = await claimNextGenerationJob({
          database,
          workerId: environment.JOB_WORKER_ID,
          lockMinutes: environment.JOB_LOCK_MINUTES,
        });
        if (!job) break;
        void processJob(job);
      }
    } catch (error) {
      console.error("BrandForge worker polling failed", {
        message:
          error instanceof Error ? error.message : "Unknown polling error",
      });
    }
    await delay(environment.JOB_POLL_MS);
  }

  while (active > 0) await delay(250);
  await recordWorkerHeartbeat("STOPPED");
}

for (const signal of ["SIGINT", "SIGTERM"] as const)
  process.once(signal, () => {
    stopping = true;
  });

void workerLoop();
