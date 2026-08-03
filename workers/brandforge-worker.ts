import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { runCreativeGeneration } from "../lib/creatives/generation-service";
import { finalizeCredits, reverseCredits } from "../lib/billing/credits";
import { WebsiteIntelligenceService } from "../lib/website-intelligence/website-service";
import { BusinessResearchService } from "../lib/business-research/service";
import { BusinessProfileSynthesisService } from "../lib/business-research/synthesis-service";
import {
  createSupabaseRiverflowJobProcessorDependencies,
  failRiverflowGenerationJob,
  processRiverflowGenerationJob,
  type RiverflowJobProcessorDependencies,
} from "../lib/ai-image/jobs/riverflow-job-processor";
import {
  analyzeDiscoveredCreative,
  collectMetaAds,
  filterCreativeEligibility,
  proposeCreativePattern,
  refreshPatternMatchesForBrand,
} from "../lib/creative-intelligence/service";
import { isCreativeIntelligenceEnabled } from "../lib/config/features";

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

const creativeJobSchema = z.object({
  userId: z.string().uuid(),
  mode: z.enum([
    "INITIAL",
    "EDIT",
    "REGENERATE_COPY",
    "REGENERATE_VISUAL",
    "REGENERATE_ALL",
    "RESTORE",
  ]),
  editedBrief: z.unknown().optional(),
  editIntent: z.enum(["COPY", "DESIGN", "COLOURS"]).optional(),
  editInstructions: z.string().max(500).optional(),
  requestedTemplateId: z.string().max(160).optional(),
  requestedSourceAssetId: z.string().uuid().optional(),
  restoreVersionId: z.string().uuid().optional(),
  campaignExecutionSlotId: z.string().uuid().optional(),
});
const websiteScanJobSchema = z.object({
  connectionId: z.string().uuid(),
  userId: z.string().uuid(),
});
const businessResearchJobSchema = z.object({ runId: z.string().uuid() });
const riverflowJobSchema = z.object({
  generationId: z.string().uuid(),
});
const creativeIntelligenceJobSchema = z.object({
  sourceId: z.string().uuid().optional(),
  creativeId: z.string().uuid().optional(),
  brandId: z.string().uuid().optional(),
  maxAds: z.number().int().min(1).max(100).optional(),
});

type ClaimedJob = {
  id: string;
  project_id: string | null;
  job_type: string;
  idempotency_key: string;
  input_payload: unknown;
};

let stopping = false;
let active = 0;

const delay = (milliseconds: number) =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

function serializeWorkerError(error: unknown) {
  if (error instanceof Error)
    return {
      code: error.name || "ERROR",
      message: error.message || "Unknown generation failure",
      error,
    };

  if (error && typeof error === "object") {
    const value = error as Record<string, unknown>;
    const code =
      typeof value.code === "string"
        ? value.code
        : typeof value.name === "string"
          ? value.name
          : "UNKNOWN";
    const details = [value.message, value.details, value.hint]
      .filter(
        (part): part is string => typeof part === "string" && part.length > 0,
      )
      .join(" | ");
    let serialized = details;
    if (!serialized)
      try {
        serialized = JSON.stringify(value);
      } catch {
        serialized = String(value);
      }
    return {
      code,
      message: serialized || "Unknown generation failure",
      error: value,
    };
  }

  return {
    code: "UNKNOWN",
    message:
      typeof error === "string" && error ? error : "Unknown generation failure",
    error,
  };
}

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

async function claimJob() {
  const { data, error } = await database.rpc("claim_generation_job", {
    worker: environment.JOB_WORKER_ID,
    lock_minutes: environment.JOB_LOCK_MINUTES,
  });
  if (error) throw error;
  const job = data as ClaimedJob | null;
  // PostgreSQL can return a composite row with all-null fields when the
  // function returns NULL. Treat that as no work rather than a failed job.
  return job?.id ? job : null;
}

async function recordTerminalCreativeFailure(job: ClaimedJob) {
  if (!job.project_id) return;
  const { data: project, error: projectError } = await database
    .from("creative_projects")
    .select("workspace_id,created_by_user_id,title")
    .eq("id", job.project_id)
    .maybeSingle();
  if (projectError || !project) {
    console.error("Could not load failed creative project", {
      jobId: job.id,
      message: projectError?.message ?? "Project not found",
    });
    return;
  }

  const { error: projectUpdateError } = await database
    .from("creative_projects")
    .update({ status: "FAILED" })
    .eq("id", job.project_id)
    .eq("workspace_id", project.workspace_id);
  if (projectUpdateError)
    console.error("Could not mark creative project as failed", {
      jobId: job.id,
      message: projectUpdateError.message,
    });

  const actionUrl = `/app/projects/${job.project_id}`;
  const { data: existingNotification, error: existingNotificationError } =
    await database
      .from("notifications")
      .select("id")
      .eq("workspace_id", project.workspace_id)
      .eq("user_id", project.created_by_user_id)
      .eq("notification_type", "CREATIVE_FAILED")
      .eq("action_url", actionUrl)
      .limit(1)
      .maybeSingle();
  if (existingNotificationError) {
    console.error("Could not check creative failure notification", {
      jobId: job.id,
      message: existingNotificationError.message,
    });
    return;
  }
  if (existingNotification) return;

  const { error: notificationError } = await database
    .from("notifications")
    .insert({
      workspace_id: project.workspace_id,
      user_id: project.created_by_user_id,
      notification_type: "CREATIVE_FAILED",
      title: "Your post needs attention",
      message: `${project.title || "Your post"} could not be completed. Open it to try again.`,
      action_url: actionUrl,
    });
  if (notificationError)
    console.error("Could not create creative failure notification", {
      jobId: job.id,
      message: notificationError.message,
    });
}

async function processJob(job: ClaimedJob) {
  active += 1;
  await recordWorkerHeartbeat();
  const heartbeat = setInterval(() => {
    void database.rpc("heartbeat_generation_job", {
      job_id: job.id,
      worker: environment.JOB_WORKER_ID,
    });
  }, 30_000);
  heartbeat.unref();

  let riverflowInput: z.infer<typeof riverflowJobSchema> | undefined;
  let riverflowDependencies: RiverflowJobProcessorDependencies | undefined;
  try {
    let result: Record<string, unknown>;
    if (job.job_type === "CREATIVE_PLANNING" && job.project_id) {
      const input = creativeJobSchema.parse(job.input_payload);
      result = await runCreativeGeneration({
        projectId: job.project_id,
        userId: input.userId,
        mode: input.mode,
        editedBrief: input.editedBrief as never,
        editIntent: input.editIntent,
        editInstructions: input.editInstructions,
        requestedTemplateId: input.requestedTemplateId,
        requestedSourceAssetId: input.requestedSourceAssetId,
        restoreVersionId: input.restoreVersionId,
        campaignExecutionSlotId: input.campaignExecutionSlotId,
        existingJobId: job.id,
      });
    } else if (job.job_type === "WEBSITE_ANALYSIS") {
      const input = websiteScanJobSchema.parse(job.input_payload);
      result = await new WebsiteIntelligenceService(database).processScan(
        input,
      );
    } else if (job.job_type === "BUSINESS_FAST_SCAN") {
      const input = businessResearchJobSchema.parse(job.input_payload);
      result = await new BusinessResearchService(database).processFastScan(
        input.runId,
      );
    } else if (job.job_type === "BUSINESS_PROFILE_SYNTHESIS") {
      const input = businessResearchJobSchema.parse(job.input_payload);
      result = await new BusinessProfileSynthesisService(database).process(
        input.runId,
      );
    } else if (job.job_type === "BUSINESS_DEEP_SCAN") {
      const input = businessResearchJobSchema.parse(job.input_payload);
      result = await new BusinessResearchService(database).processDeepScan(
        input.runId,
      );
    } else if (job.job_type === "RIVERFLOW_IMAGE_GENERATION") {
      riverflowInput = riverflowJobSchema.parse(job.input_payload);
      riverflowDependencies = createSupabaseRiverflowJobProcessorDependencies({
        workerId: environment.JOB_WORKER_ID,
        heartbeat: async () => {
          const { error } = await database.rpc("heartbeat_generation_job", {
            job_id: job.id,
            worker: environment.JOB_WORKER_ID,
          });
          if (error) throw error;
        },
      });
      result = await processRiverflowGenerationJob(
        {
          generationId: riverflowInput.generationId,
          jobId: job.id,
          workerId: environment.JOB_WORKER_ID,
        },
        riverflowDependencies,
      );
    } else if (job.job_type === "COLLECT_META_ADS") {
      if (!isCreativeIntelligenceEnabled()) {
        result = { skipped: "creative-intelligence-disabled" };
      } else {
        const input = creativeIntelligenceJobSchema.parse(job.input_payload);
        if (!input.sourceId)
          throw new Error("Meta collection job is missing a source.");
        result = await collectMetaAds(input.sourceId, input.maxAds);
      }
    } else if (job.job_type === "ANALYZE_DISCOVERED_CREATIVE") {
      if (!isCreativeIntelligenceEnabled()) {
        result = { skipped: "creative-intelligence-disabled" };
      } else {
        const input = creativeIntelligenceJobSchema.parse(job.input_payload);
        if (!input.creativeId)
          throw new Error("Creative analysis job is missing a creative.");
        result = await analyzeDiscoveredCreative(input.creativeId);
      }
    } else if (job.job_type === "FILTER_CREATIVE_ELIGIBILITY") {
      if (!isCreativeIntelligenceEnabled()) {
        result = { skipped: "creative-intelligence-disabled" };
      } else {
        const input = creativeIntelligenceJobSchema.parse(job.input_payload);
        if (!input.creativeId)
          throw new Error("Creative eligibility job is missing a creative.");
        result = await filterCreativeEligibility(input.creativeId);
      }
    } else if (job.job_type === "PROPOSE_CREATIVE_PATTERN") {
      if (!isCreativeIntelligenceEnabled()) {
        result = { skipped: "creative-intelligence-disabled" };
      } else {
        const input = creativeIntelligenceJobSchema.parse(job.input_payload);
        if (!input.creativeId)
          throw new Error("Pattern proposal job is missing a creative.");
        result = await proposeCreativePattern(input.creativeId);
      }
    } else if (job.job_type === "MATCH_PATTERNS_TO_BRAND") {
      if (!isCreativeIntelligenceEnabled()) {
        result = { skipped: "creative-intelligence-disabled" };
      } else {
        const input = creativeIntelligenceJobSchema.parse(job.input_payload);
        if (!input.brandId)
          throw new Error("Pattern match job is missing a brand.");
        result = await refreshPatternMatchesForBrand(input.brandId);
      }
    } else {
      throw new Error(`Unsupported queued job type: ${job.job_type}`);
    }
    const { data: completionRecorded, error } = await database.rpc(
      "complete_generation_job",
      {
        job_id: job.id,
        worker: environment.JOB_WORKER_ID,
        output: result,
      },
    );
    if (error) throw error;
    if (!completionRecorded)
      throw new Error(
        "Generation completed without a confirmed successful job transition.",
      );
    if (job.job_type === "CREATIVE_PLANNING")
      await finalizeCredits(job.idempotency_key);
  } catch (error) {
    if (
      job.job_type === "RIVERFLOW_IMAGE_GENERATION" &&
      riverflowInput &&
      riverflowDependencies
    ) {
      const normalized = await failRiverflowGenerationJob(
        {
          generationId: riverflowInput.generationId,
          jobId: job.id,
          workerId: environment.JOB_WORKER_ID,
          error,
        },
        riverflowDependencies.repository,
        riverflowDependencies.log,
      );
      console.warn("Riverflow generation job stopped", {
        jobId: job.id,
        generationId: riverflowInput.generationId,
        failureCode: normalized.code,
        retryable: normalized.retryable,
      });
      return;
    }
    const failure = serializeWorkerError(error);
    console.error("BrandForge job attempt failed", {
      jobId: job.id,
      code: failure.code,
      message: failure.message,
      error: failure.error,
    });
    const { data: failureRecorded, error: failureRecordError } =
      await database.rpc("fail_generation_job", {
        job_id: job.id,
        worker: environment.JOB_WORKER_ID,
        code: failure.code,
        user_message:
          job.job_type === "WEBSITE_ANALYSIS"
            ? "BrandForge could not complete this website scan. Please try again."
            : "BrandForge could not complete this creative. Open it to try again.",
        internal_message: failure.message.slice(0, 3_000),
      });
    if (failureRecordError || !failureRecorded)
      console.error("Could not record BrandForge job failure", {
        jobId: job.id,
        message:
          failureRecordError?.message ?? "The worker no longer owns this job.",
      });
    const { data: failedJob, error: failedJobError } = await database
      .from("generation_jobs")
      .select("status")
      .eq("id", job.id)
      .maybeSingle();
    if (failedJobError)
      console.error("Could not read BrandForge job failure status", {
        jobId: job.id,
        message: failedJobError.message,
      });
    if (
      failedJob?.status === "FAILED" &&
      job.job_type === "CREATIVE_PLANNING"
    ) {
      await reverseCredits(job.idempotency_key, "Generation failed.");
      await recordTerminalCreativeFailure(job);
    }
  } finally {
    clearInterval(heartbeat);
    active -= 1;
    await recordWorkerHeartbeat();
  }
}

async function workerLoop() {
  await recordWorkerHeartbeat();
  while (!stopping) {
    try {
      while (!stopping && active < environment.JOB_CONCURRENCY) {
        const job = await claimJob();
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
