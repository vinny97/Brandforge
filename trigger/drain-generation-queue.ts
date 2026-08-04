import { logger, schedules } from "@trigger.dev/sdk";
import { createClient } from "@supabase/supabase-js";
import { claimNextGenerationJob } from "../lib/jobs/claim-generation-job";
import { processClaimedGenerationJob } from "../lib/jobs/process-generation-job";

function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required for Trigger jobs.",
    );
  }
  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

/**
 * Safety-net poller: picks up any QUEUED jobs that missed direct dispatch
 * (e.g. Trigger was briefly down when the row was inserted).
 * Runs every minute when deployed.
 */
export const drainGenerationQueue = schedules.task({
  id: "drain-generation-queue",
  cron: "* * * * *",
  maxDuration: 300,
  run: async () => {
    if (process.env.FEATURE_TRIGGER_DRAIN === "false") {
      logger.info("Drain disabled via FEATURE_TRIGGER_DRAIN=false");
      return { processed: 0, skipped: true };
    }

    const database = createAdminClient();
    const workerId =
      process.env.JOB_WORKER_ID?.trim() || "trigger-drain-worker";
    const maxJobs = Math.min(
      8,
      Math.max(1, Number(process.env.TRIGGER_DRAIN_BATCH ?? "3")),
    );
    const lockMinutes = Number(process.env.JOB_LOCK_MINUTES ?? "15");

    let processed = 0;
    let completed = 0;
    let failed = 0;

    for (let i = 0; i < maxJobs; i += 1) {
      const claimed = await claimNextGenerationJob({
        database,
        workerId,
        lockMinutes,
      });
      if (!claimed) break;

      processed += 1;
      logger.info("Drain claimed job", {
        jobId: claimed.id,
        jobType: claimed.job_type,
      });

      const outcome = await processClaimedGenerationJob({
        job: claimed,
        database,
        workerId,
      });
      if (outcome.ok) completed += 1;
      else failed += 1;
    }

    logger.info("Drain batch finished", { processed, completed, failed });
    return { processed, completed, failed };
  },
});
