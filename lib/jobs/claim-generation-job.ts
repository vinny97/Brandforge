import type { SupabaseClient } from "@supabase/supabase-js";
import type { ClaimedGenerationJob } from "@/lib/jobs/types";

function asClaimedJob(data: unknown): ClaimedGenerationJob | null {
  if (!data || typeof data !== "object") return null;
  const job = data as ClaimedGenerationJob;
  return job.id ? job : null;
}

/** Claim the next due generation job (poll-based workers). */
export async function claimNextGenerationJob(input: {
  database: SupabaseClient;
  workerId: string;
  lockMinutes?: number;
}): Promise<ClaimedGenerationJob | null> {
  const { data, error } = await input.database.rpc("claim_generation_job", {
    worker: input.workerId,
    lock_minutes: input.lockMinutes ?? 10,
  });
  if (error) throw error;
  return asClaimedJob(data);
}

/**
 * Claim a specific queued job by id (Google Cloud Run / Cloud Tasks dispatch path).
 * Falls back to direct update when the by-id RPC is not yet migrated.
 */
export async function claimGenerationJobById(input: {
  database: SupabaseClient;
  workerId: string;
  jobId: string;
  lockMinutes?: number;
}): Promise<ClaimedGenerationJob | null> {
  const lockMinutes = input.lockMinutes ?? 10;

  const { data: rpcData, error: rpcError } = await input.database.rpc(
    "claim_generation_job_by_id",
    {
      job_id: input.jobId,
      worker: input.workerId,
      lock_minutes: lockMinutes,
    },
  );

  if (!rpcError) return asClaimedJob(rpcData);

  // RPC missing or unavailable — claim via conditional update.
  if (
    !/claim_generation_job_by_id|function .* does not exist|PGRST202/i.test(
      rpcError.message,
    )
  ) {
    throw rpcError;
  }

  const now = new Date();
  const lockExpires = new Date(
    now.getTime() + Math.max(1, lockMinutes) * 60_000,
  ).toISOString();

  const { data: updated, error: updateError } = await input.database
    .from("generation_jobs")
    .update({
      status: "PROCESSING",
      locked_at: now.toISOString(),
      lock_expires_at: lockExpires,
      locked_by: input.workerId,
      heartbeat_at: now.toISOString(),
      started_at: now.toISOString(),
      updated_at: now.toISOString(),
    })
    .eq("id", input.jobId)
    .in("status", ["QUEUED", "PROCESSING"])
    .select(
      "id, project_id, job_type, idempotency_key, input_payload, workspace_id, status",
    )
    .maybeSingle();

  if (updateError) throw updateError;
  if (!updated) return null;

  // Bump attempt_count separately so we do not need a SQL expression in update.
  await input.database.rpc("heartbeat_generation_job", {
    job_id: input.jobId,
    worker: input.workerId,
  });

  return asClaimedJob(updated);
}
