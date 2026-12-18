import "server-only";

import {
  enqueueCloudTask,
  WORKER_TOKEN_HEADER,
} from "@/lib/jobs/cloud-tasks-client";

export type DispatchGenerationJobResult = {
  dispatched: boolean;
  taskName?: string;
  transport?: "cloud-tasks" | "cloud-run-direct";
  reason?: string;
};

function trimmedEnv(name: string): string {
  return process.env[name]?.trim() ?? "";
}

function normalizeBaseUrl(raw: string): string {
  return raw.replace(/\/+$/, "");
}

/**
 * Offload a Supabase generation_jobs row to Google Cloud Run (via Cloud Tasks)
 * when configured. Safe no-op when disabled — the embedded worker or
 * Cloud Scheduler safety-net drain will still claim the QUEUED row.
 */
export function isCloudRunJobsEnabled(): boolean {
  if (process.env.FEATURE_CLOUD_RUN_JOBS === "false") return false;
  if (process.env.FEATURE_CLOUD_RUN_JOBS === "true") {
    return Boolean(trimmedEnv("CLOUD_RUN_WORKER_URL"));
  }
  return Boolean(
    trimmedEnv("CLOUD_RUN_WORKER_URL") &&
      (trimmedEnv("GOOGLE_CLOUD_PROJECT") ||
        process.env.CLOUD_RUN_DIRECT_DISPATCH === "true"),
  );
}

export async function dispatchGenerationJob(input: {
  jobId: string;
  jobType?: string;
}): Promise<DispatchGenerationJobResult> {
  if (!isCloudRunJobsEnabled()) {
    return { dispatched: false, reason: "cloud-run-disabled" };
  }

  const workerBaseUrl = normalizeBaseUrl(trimmedEnv("CLOUD_RUN_WORKER_URL"));
  if (!workerBaseUrl) {
    return { dispatched: false, reason: "missing-worker-url" };
  }

  const targetUrl = `${workerBaseUrl}/workers/process-generation-job`;
  const workerSecret = trimmedEnv("CLOUD_RUN_WORKER_SECRET");
  const payload = {
    jobId: input.jobId,
    ...(input.jobType ? { jobType: input.jobType } : {}),
  };

  // Optional direct dispatch mode for local development against `npm run dev:cloud-run-worker`.
  if (process.env.CLOUD_RUN_DIRECT_DISPATCH === "true") {
    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (workerSecret) {
        headers[WORKER_TOKEN_HEADER] = workerSecret;
      }
      const response = await fetch(targetUrl, {
        method: "POST",
        headers,
        body: JSON.stringify(payload),
      });
      if (!response.ok) {
        throw new Error(`Direct worker dispatch returned HTTP ${response.status}`);
      }
      return {
        dispatched: true,
        transport: "cloud-run-direct",
      };
    } catch (error) {
      console.error("[jobs] Failed direct dispatch to Cloud Run worker", {
        jobId: input.jobId,
        jobType: input.jobType,
        message: error instanceof Error ? error.message : String(error),
      });
      return {
        dispatched: false,
        reason: error instanceof Error ? error.message : "direct-dispatch-failed",
      };
    }
  }

  const projectId = trimmedEnv("GOOGLE_CLOUD_PROJECT");
  const location =
    trimmedEnv("CLOUD_TASKS_LOCATION") ||
    trimmedEnv("CLOUD_RUN_REGION") ||
    "europe-west1";
  const queue =
    trimmedEnv("CLOUD_TASKS_QUEUE") || "brandforge-generation-jobs";
  const oidcServiceAccountEmail = trimmedEnv(
    "CLOUD_TASKS_OIDC_SERVICE_ACCOUNT_EMAIL",
  );

  if (!projectId) {
    console.error("[jobs] GOOGLE_CLOUD_PROJECT is required for Cloud Tasks dispatch", {
      jobId: input.jobId,
      jobType: input.jobType,
    });
    return { dispatched: false, reason: "missing-gcp-project" };
  }

  try {
    const created = await enqueueCloudTask({
      projectId,
      location,
      queue,
      targetUrl,
      payload,
      workerSecret: workerSecret || undefined,
      oidcServiceAccountEmail: oidcServiceAccountEmail || undefined,
      oidcAudience: workerBaseUrl,
      dispatchDeadlineSeconds: 1800,
    });
    return {
      dispatched: true,
      taskName: created.taskName,
      transport: "cloud-tasks",
    };
  } catch (error) {
    console.error("[jobs] Failed to enqueue job to Google Cloud Tasks", {
      jobId: input.jobId,
      jobType: input.jobType,
      message: error instanceof Error ? error.message : String(error),
    });
    // Leave the row QUEUED so Cloud Scheduler drain / embedded worker can still pick it up.
    return {
      dispatched: false,
      reason: error instanceof Error ? error.message : "cloud-tasks-enqueue-failed",
    };
  }
}
