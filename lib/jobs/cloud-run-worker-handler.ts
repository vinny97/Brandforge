import { timingSafeEqual } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import {
  claimGenerationJobById,
  claimNextGenerationJob,
} from "@/lib/jobs/claim-generation-job";
import { WORKER_TOKEN_HEADER } from "@/lib/jobs/cloud-tasks-client";
import { processClaimedGenerationJob } from "@/lib/jobs/process-generation-job";
import type { ClaimedGenerationJob } from "@/lib/jobs/types";

const processJobPayloadSchema = z.object({
  jobId: z.string().uuid(),
  jobType: z.string().optional(),
});

const drainPayloadSchema = z
  .object({
    maxJobs: z.coerce.number().int().min(1).max(8).optional(),
  })
  .optional();

export type CloudRunWorkerRequest = {
  method: string;
  pathname: string;
  headers: Record<string, string | string[] | undefined>;
  rawBody: string;
};

export type CloudRunWorkerResponse = {
  status: number;
  body: Record<string, unknown>;
};

export type CloudRunWorkerDependencies = {
  database?: SupabaseClient;
  workerId: string;
  workerSecret: string;
  drainSecret?: string;
  lockMinutes?: number;
  defaultDrainBatch?: number;
  drainDisabled?: boolean;
  claimById?: (input: {
    workerId: string;
    jobId: string;
    lockMinutes: number;
  }) => Promise<ClaimedGenerationJob | null>;
  claimNext?: (input: {
    workerId: string;
    lockMinutes: number;
  }) => Promise<ClaimedGenerationJob | null>;
  processJob?: (input: {
    job: ClaimedGenerationJob;
    workerId: string;
  }) => Promise<{ ok: boolean; result?: unknown }>;
  getJobStatus?: (jobId: string) => Promise<string | null>;
  recordHeartbeat?: (activeJobs: number, status?: string) => Promise<void>;
};

function readHeader(
  headers: Record<string, string | string[] | undefined>,
  name: string,
): string {
  const lower = name.toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() !== lower) continue;
    if (Array.isArray(value)) return value[0]?.trim() ?? "";
    return value?.trim() ?? "";
  }
  return "";
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a, "utf8");
  const right = Buffer.from(b, "utf8");
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

export function isAuthorizedWorkerRequest(
  headers: Record<string, string | string[] | undefined>,
  allowedSecrets: string[],
): boolean {
  const validSecrets = allowedSecrets.map((s) => s.trim()).filter(Boolean);
  if (validSecrets.length === 0) return false;

  const tokenHeader = readHeader(headers, WORKER_TOKEN_HEADER);
  if (tokenHeader && validSecrets.some((secret) => safeEqual(tokenHeader, secret))) {
    return true;
  }

  const authHeader = readHeader(headers, "authorization");
  if (authHeader.toLowerCase().startsWith("bearer ")) {
    const bearer = authHeader.slice(7).trim();
    if (bearer && validSecrets.some((secret) => safeEqual(bearer, secret))) {
      return true;
    }
  }

  return false;
}

export function createCloudRunWorkerHandler(deps: CloudRunWorkerDependencies) {
  const lockMinutes = Math.min(60, Math.max(1, deps.lockMinutes ?? 15));
  const defaultDrainBatch = Math.min(8, Math.max(1, deps.defaultDrainBatch ?? 3));

  let activeJobs = 0;

  const claimById =
    deps.claimById ??
    (async (input) => {
      if (!deps.database) throw new Error("Supabase database client is required.");
      return claimGenerationJobById({
        database: deps.database,
        workerId: input.workerId,
        jobId: input.jobId,
        lockMinutes: input.lockMinutes,
      });
    });

  const claimNext =
    deps.claimNext ??
    (async (input) => {
      if (!deps.database) throw new Error("Supabase database client is required.");
      return claimNextGenerationJob({
        database: deps.database,
        workerId: input.workerId,
        lockMinutes: input.lockMinutes,
      });
    });

  const processJob =
    deps.processJob ??
    (async (input) => {
      if (!deps.database) throw new Error("Supabase database client is required.");
      return processClaimedGenerationJob({
        job: input.job,
        database: deps.database,
        workerId: input.workerId,
      });
    });

  const getJobStatus =
    deps.getJobStatus ??
    (async (jobId: string) => {
      if (!deps.database) return null;
      const { data } = await deps.database
        .from("generation_jobs")
        .select("status")
        .eq("id", jobId)
        .maybeSingle();
      return typeof data?.status === "string" ? data.status : null;
    });

  const recordHeartbeat =
    deps.recordHeartbeat ??
    (async (currentJobs: number, status = "ACTIVE") => {
      if (!deps.database) return;
      const { error } = await deps.database.from("worker_heartbeats").upsert({
        worker_id: deps.workerId,
        worker_type: "CLOUD_RUN_WORKER",
        status,
        current_jobs: currentJobs,
        heartbeat_at: new Date().toISOString(),
        metadata: {
          pid: process.pid,
          service: process.env.K_SERVICE ?? "brandforge-worker",
          revision: process.env.K_REVISION ?? "local",
        },
      });
      if (error) {
        console.warn("[cloud-run-worker] Heartbeat update failed", {
          message: error.message,
        });
      }
    });

  async function handle(
    request: CloudRunWorkerRequest,
  ): Promise<CloudRunWorkerResponse> {
    const method = request.method.toUpperCase();
    const pathname = request.pathname.replace(/\/+$/, "") || "/";

    if (method === "GET" && (pathname === "/health" || pathname === "/")) {
      return {
        status: 200,
        body: {
          ok: true,
          workerId: deps.workerId,
          activeJobs,
        },
      };
    }

    if (method !== "POST") {
      return {
        status: 405,
        body: { error: "Method not allowed." },
      };
    }

    if (pathname === "/workers/process-generation-job") {
      if (!deps.workerSecret.trim()) {
        return {
          status: 503,
          body: { error: "CLOUD_RUN_WORKER_SECRET is not configured." },
        };
      }
      if (!isAuthorizedWorkerRequest(request.headers, [deps.workerSecret])) {
        return {
          status: 401,
          body: { error: "Unauthorised." },
        };
      }

      let jsonBody: unknown;
      try {
        jsonBody = request.rawBody ? JSON.parse(request.rawBody) : {};
      } catch {
        return {
          status: 400,
          body: { error: "Invalid JSON payload." },
        };
      }

      const parsed = processJobPayloadSchema.safeParse(jsonBody);
      if (!parsed.success) {
        return {
          status: 400,
          body: {
            error: "Invalid job payload.",
            issues: parsed.error.issues,
          },
        };
      }

      const { jobId, jobType } = parsed.data;
      activeJobs += 1;
      await recordHeartbeat(activeJobs).catch(() => undefined);

      try {
        const claimed = await claimById({
          workerId: deps.workerId,
          jobId,
          lockMinutes,
        });

        if (!claimed) {
          return {
            status: 200,
            body: { status: "skipped", jobId },
          };
        }

        const outcome = await processJob({
          job: claimed,
          workerId: deps.workerId,
        });

        if (!outcome.ok) {
          // If Supabase re-queued the job for retry, signal 503 so Cloud Tasks
          // backs off and retries cleanly. Terminal FAILED jobs return 200.
          const postStatus = await getJobStatus(claimed.id).catch(() => null);
          if (postStatus === "QUEUED") {
            return {
              status: 503,
              body: {
                status: "retry",
                jobId: claimed.id,
                jobType: claimed.job_type,
              },
            };
          }
          return {
            status: 200,
            body: {
              status: "failed",
              jobId: claimed.id,
              jobType: claimed.job_type,
            },
          };
        }

        return {
          status: 200,
          body: {
            status: "completed",
            jobId: claimed.id,
            jobType: claimed.job_type ?? jobType,
            result: outcome.result,
          },
        };
      } catch (error) {
        console.error("[cloud-run-worker] Unexpected job processing error", {
          jobId,
          jobType,
          message: error instanceof Error ? error.message : String(error),
        });
        return {
          status: 500,
          body: {
            status: "error",
            jobId,
            error: error instanceof Error ? error.message : "Unknown error",
          },
        };
      } finally {
        activeJobs = Math.max(0, activeJobs - 1);
        await recordHeartbeat(activeJobs).catch(() => undefined);
      }
    }

    if (pathname === "/workers/drain-generation-queue") {
      const secrets = [deps.workerSecret, deps.drainSecret ?? ""].filter(
        (s) => s.trim().length > 0,
      );
      if (secrets.length === 0) {
        return {
          status: 503,
          body: { error: "Worker drain secret is not configured." },
        };
      }
      if (!isAuthorizedWorkerRequest(request.headers, secrets)) {
        return {
          status: 401,
          body: { error: "Unauthorised." },
        };
      }

      if (deps.drainDisabled) {
        return {
          status: 200,
          body: { processed: 0, completed: 0, failed: 0, skipped: true },
        };
      }

      let maxJobs = defaultDrainBatch;
      if (request.rawBody.trim()) {
        try {
          const parsed = drainPayloadSchema.safeParse(
            JSON.parse(request.rawBody),
          );
          if (parsed.success && parsed.data?.maxJobs) {
            maxJobs = parsed.data.maxJobs;
          }
        } catch {
          // Ignore non-JSON cron body (Cloud Scheduler often sends an empty body).
        }
      }

      let processed = 0;
      let completed = 0;
      let failed = 0;

      for (let i = 0; i < maxJobs; i += 1) {
        const claimed = await claimNext({
          workerId: deps.workerId,
          lockMinutes,
        });
        if (!claimed) break;

        processed += 1;
        activeJobs += 1;
        await recordHeartbeat(activeJobs).catch(() => undefined);

        try {
          const outcome = await processJob({
            job: claimed,
            workerId: deps.workerId,
          });
          if (outcome.ok) completed += 1;
          else failed += 1;
        } catch (error) {
          failed += 1;
          console.error("[cloud-run-worker] Drain job threw unexpectedly", {
            jobId: claimed.id,
            jobType: claimed.job_type,
            message: error instanceof Error ? error.message : String(error),
          });
        } finally {
          activeJobs = Math.max(0, activeJobs - 1);
          await recordHeartbeat(activeJobs).catch(() => undefined);
        }
      }

      return {
        status: 200,
        body: { processed, completed, failed },
      };
    }

    return {
      status: 404,
      body: { error: "Not found." },
    };
  }

  return {
    handle,
    getActiveJobs: () => activeJobs,
    recordHeartbeat,
  };
}
