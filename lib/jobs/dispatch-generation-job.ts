import "server-only";

/**
 * Offload a Supabase generation_jobs row to Trigger.dev when configured.
 * Safe no-op when Trigger is disabled — the embedded Render worker will claim it.
 */
export function isTriggerJobsEnabled(): boolean {
  if (process.env.FEATURE_TRIGGER_JOBS === "false") return false;
  if (process.env.FEATURE_TRIGGER_JOBS === "true") return true;
  return Boolean(process.env.TRIGGER_SECRET_KEY?.trim());
}

export async function dispatchGenerationJobToTrigger(input: {
  jobId: string;
  jobType?: string;
}): Promise<{ dispatched: boolean; runId?: string; reason?: string }> {
  if (!isTriggerJobsEnabled()) {
    return { dispatched: false, reason: "trigger-disabled" };
  }

  try {
    const { tasks } = await import("@trigger.dev/sdk");
    const handle = await tasks.trigger("process-generation-job", {
      jobId: input.jobId,
      jobType: input.jobType,
    });
    return { dispatched: true, runId: handle.id };
  } catch (error) {
    console.error("[jobs] Failed to dispatch job to Trigger.dev", {
      jobId: input.jobId,
      jobType: input.jobType,
      message: error instanceof Error ? error.message : String(error),
    });
    // Leave the row QUEUED so embedded/drain worker can still pick it up.
    return {
      dispatched: false,
      reason: error instanceof Error ? error.message : "dispatch-failed",
    };
  }
}
