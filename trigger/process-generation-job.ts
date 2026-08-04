import { logger, schemaTask } from "@trigger.dev/sdk";
import { z } from "zod";
import { createClient } from "@supabase/supabase-js";
import { claimGenerationJobById } from "../lib/jobs/claim-generation-job";
import { processClaimedGenerationJob } from "../lib/jobs/process-generation-job";

const payloadSchema = z.object({
  jobId: z.string().uuid(),
  jobType: z.string().optional(),
});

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
 * Processes one Supabase generation_jobs row on Trigger.dev infrastructure
 * so heavy creative / scan work stays off the free Render box.
 */
export const processGenerationJob = schemaTask({
  id: "process-generation-job",
  schema: payloadSchema,
  queue: {
    concurrencyLimit: 4,
  },
  retry: {
    maxAttempts: 3,
  },
  run: async (payload) => {
    const database = createAdminClient();
    const workerId =
      process.env.JOB_WORKER_ID?.trim() ||
      `trigger-${process.env.TRIGGER_RUN_ID ?? "worker"}`;

    logger.info("Claiming generation job", {
      jobId: payload.jobId,
      jobType: payload.jobType,
      workerId,
    });

    const claimed = await claimGenerationJobById({
      database,
      workerId,
      jobId: payload.jobId,
      lockMinutes: Number(process.env.JOB_LOCK_MINUTES ?? "15"),
    });

    if (!claimed) {
      logger.info("Job not claimable (already done or locked)", {
        jobId: payload.jobId,
      });
      return { status: "skipped", jobId: payload.jobId };
    }

    logger.info("Processing generation job", {
      jobId: claimed.id,
      jobType: claimed.job_type,
    });

    const outcome = await processClaimedGenerationJob({
      job: claimed,
      database,
      workerId,
      onHeartbeat: () => {
        logger.debug("Job heartbeat", { jobId: claimed.id });
      },
    });

    if (!outcome.ok) {
      logger.warn("Generation job finished with failure handling", {
        jobId: claimed.id,
      });
      return { status: "failed", jobId: claimed.id };
    }

    logger.info("Generation job completed", {
      jobId: claimed.id,
      jobType: claimed.job_type,
    });
    return {
      status: "completed",
      jobId: claimed.id,
      jobType: claimed.job_type,
      result: outcome.result,
    };
  },
});
