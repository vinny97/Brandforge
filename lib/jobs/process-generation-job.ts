import { processGpuJob } from "@/lib/gpu/service";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { runCreativeGeneration } from "@/lib/creatives/generation-service";
import { finalizeCredits, reverseCredits } from "@/lib/billing/credits";
import { WebsiteIntelligenceService } from "@/lib/website-intelligence/website-service";
import { BusinessResearchService } from "@/lib/business-research/service";
import { BusinessProfileSynthesisService } from "@/lib/business-research/synthesis-service";
import {
  createSupabaseRiverflowJobProcessorDependencies,
  failRiverflowGenerationJob,
  processRiverflowGenerationJob,
  type RiverflowJobProcessorDependencies,
} from "@/lib/ai-image/jobs/riverflow-job-processor";
import {
  analyzeDiscoveredCreative,
  collectMetaAds,
  filterCreativeEligibility,
  proposeCreativePattern,
  refreshPatternMatchesForBrand,
} from "@/lib/creative-intelligence/service";
import { isCreativeIntelligenceEnabled } from "@/lib/config/features";
import { runAutopilotReelGeneration } from "@/lib/brandforge/video/autopilot-reel-service";
import { TIKTOK_SLIDESHOW_VISUAL_MODES } from "@/lib/creatives/tiktok-slideshow/types";
import type { ClaimedGenerationJob } from "@/lib/jobs/types";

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
  requestedImageModel: z.string().max(160).optional(),
  requestedSlideshowTemplateId: z.string().max(80).optional(),
  requestedSlideshowVisualMode: z
    .enum(TIKTOK_SLIDESHOW_VISUAL_MODES)
    .optional(),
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

export function serializeWorkerError(error: unknown) {
  if (error instanceof Error) {
    const domainCode =
      "code" in error && typeof (error as { code?: unknown }).code === "string"
        ? String((error as { code: string }).code)
        : null;
    // CreativePlanningError keeps a customer-safe message but may carry the
    // full Vertex/OpenRouter/OpenAI attempt chain in internalDetail.
    const internalDetail =
      "internalDetail" in error &&
      typeof (error as { internalDetail?: unknown }).internalDetail === "string"
        ? String((error as { internalDetail: string }).internalDetail).trim()
        : "";
    // StructuredCompletionError message already includes the full chain.
    const diagnostic =
      internalDetail ||
      (error.name === "StructuredCompletionError" ? error.message : "") ||
      error.message;
    const providerCreditsExhausted =
      /(?:no credits remaining|add\s+\d+\s+credits?|add credits to continue|insufficient[_ -]?quota|billing[^.\n]*credit|credit[^.\n]*billing)/i.test(
        diagnostic,
      );
    const providerChainExhausted =
      /Structured completion failed \[creative_brief\]/i.test(diagnostic);
    return {
      // Prefer DomainError.code (e.g. CREATIVE_PLANNING_FAILED) over class name.
      // Provider credit exhaustion is an operational configuration issue, not a
      // transient job failure. Naming it lets the job transition fail once,
      // rather than spending every retry on the same unavailable provider.
      code: providerCreditsExhausted
        ? "AI_PROVIDER_CREDITS_EXHAUSTED"
        : providerChainExhausted
          ? "AI_PROVIDER_CHAIN_EXHAUSTED"
          : domainCode || error.name || "ERROR",
      message: diagnostic || "Unknown generation failure",
      error,
    };
  }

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

export function classifyCreativeWorkerFailure(input: {
  jobType: string;
  code: string;
}) {
  const htmlRenderFailed = input.code.startsWith("HTML_RENDERER_");
  const imageGenerationFailed =
    input.code === "IMAGE_GENERATION_FAILED" ||
    input.code === "ImageGenerationError";
  const planningFailed =
    input.jobType === "CREATIVE_PLANNING" &&
    !imageGenerationFailed &&
    !htmlRenderFailed;

  return {
    stageHint:
      input.jobType === "CREATIVE_PLANNING"
        ? htmlRenderFailed
          ? "creative_render"
          : imageGenerationFailed
            ? "image_generation"
            : "creative_planning_text"
        : input.jobType,
    userMessage: htmlRenderFailed
      ? "BrandForge could not render this creative. Please try again."
      : input.jobType === "WEBSITE_ANALYSIS"
        ? "BrandForge could not complete this website scan. Please try again."
        : planningFailed
          ? "BrandForge could not plan this creative. Please try again."
          : "BrandForge could not complete this creative. Open it to try again.",
  };
}

async function recordTerminalCreativeFailure(
  database: SupabaseClient,
  job: ClaimedGenerationJob,
) {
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

  // `runCreativeGeneration` normally writes this status itself. Keep the
  // worker's terminal path as a backstop: an older deployment or an unexpected
  // failure must never leave an onboarding preview item looking like it is
  // still being created.
  try {
    const { writeBackOnboardingPreviewItem } =
      await import("@/lib/onboarding/preview-writeback");
    const preview = await writeBackOnboardingPreviewItem(database, {
      projectId: job.project_id,
      generationStatus: "FAILED",
    });
    if (preview.updated) {
      // Keep the workspace in the preview-generation states: the "creating"
      // step owns the failure/retry UI (preview-status polling + retry action).
      // Moving to AWAITING_UPGRADE here would route a client whose free posts
      // just failed straight to the paywall.
      console.warn("Onboarding preview item failed terminally", {
        jobId: job.id,
        workspaceId: project.workspace_id,
      });
    }
  } catch (previewError) {
    console.error("Could not update failed onboarding preview", {
      jobId: job.id,
      message:
        previewError instanceof Error ? previewError.message : "Unknown error",
    });
  }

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

/**
 * Process a claimed generation job end-to-end (shared by Cloud Run worker + Trigger.dev).
 */
export async function processClaimedGenerationJob(input: {
  job: ClaimedGenerationJob;
  database: SupabaseClient;
  workerId: string;
  onHeartbeat?: () => void | Promise<void>;
}): Promise<{ ok: true; result: Record<string, unknown> } | { ok: false }> {
  const { job, database, workerId } = input;
  const heartbeat = setInterval(() => {
    void database.rpc("heartbeat_generation_job", {
      job_id: job.id,
      worker: workerId,
    });
    void input.onHeartbeat?.();
  }, 30_000);
  if (typeof heartbeat.unref === "function") heartbeat.unref();

  let riverflowInput: z.infer<typeof riverflowJobSchema> | undefined;
  let riverflowDependencies: RiverflowJobProcessorDependencies | undefined;

  try {
    let result: Record<string, unknown>;
    if (job.job_type === "GPU_GENERATION") {
      const payload = z.object({ gpuJobId: z.string().uuid() }).parse(job.input_payload);
      const output = await processGpuJob(payload.gpuJobId);
      result = { assetId: output.assetId };
    } else if (job.job_type === "CREATIVE_PLANNING" && job.project_id) {
      const payload = creativeJobSchema.parse(job.input_payload);
      const { data: creativeProject } = await database
        .from("creative_projects")
        .select("creative_type")
        .eq("id", job.project_id)
        .maybeSingle();
      if (creativeProject?.creative_type === "SHORT_REEL") {
        result = await runAutopilotReelGeneration({
          database,
          projectId: job.project_id,
          userId: payload.userId,
          jobId: job.id,
        });
      } else {
        result = await runCreativeGeneration({
          projectId: job.project_id,
          userId: payload.userId,
          mode: payload.mode,
          editedBrief: payload.editedBrief as never,
          editIntent: payload.editIntent,
          editInstructions: payload.editInstructions,
          requestedTemplateId: payload.requestedTemplateId,
          requestedSourceAssetId: payload.requestedSourceAssetId,
          requestedImageModel: payload.requestedImageModel,
          requestedSlideshowTemplateId: payload.requestedSlideshowTemplateId,
          requestedSlideshowVisualMode: payload.requestedSlideshowVisualMode,
          restoreVersionId: payload.restoreVersionId,
          campaignExecutionSlotId: payload.campaignExecutionSlotId,
          existingJobId: job.id,
        });
      }
    } else if (job.job_type === "WEBSITE_ANALYSIS") {
      const payload = websiteScanJobSchema.parse(job.input_payload);
      result = await new WebsiteIntelligenceService(database).processScan(
        payload,
      );
    } else if (job.job_type === "BUSINESS_FAST_SCAN") {
      const payload = businessResearchJobSchema.parse(job.input_payload);
      result = await new BusinessResearchService(database).processFastScan(
        payload.runId,
      );
    } else if (job.job_type === "BUSINESS_PROFILE_SYNTHESIS") {
      const payload = businessResearchJobSchema.parse(job.input_payload);
      result = await new BusinessProfileSynthesisService(database).process(
        payload.runId,
      );
    } else if (job.job_type === "BUSINESS_DEEP_SCAN") {
      const payload = businessResearchJobSchema.parse(job.input_payload);
      result = await new BusinessResearchService(database).processDeepScan(
        payload.runId,
      );
    } else if (job.job_type === "RIVERFLOW_IMAGE_GENERATION") {
      riverflowInput = riverflowJobSchema.parse(job.input_payload);
      riverflowDependencies = createSupabaseRiverflowJobProcessorDependencies({
        workerId,
        heartbeat: async () => {
          const { error } = await database.rpc("heartbeat_generation_job", {
            job_id: job.id,
            worker: workerId,
          });
          if (error) throw error;
        },
      });
      result = await processRiverflowGenerationJob(
        {
          generationId: riverflowInput.generationId,
          jobId: job.id,
          workerId,
        },
        riverflowDependencies,
      );
    } else if (job.job_type === "COLLECT_META_ADS") {
      if (!isCreativeIntelligenceEnabled()) {
        result = { skipped: "creative-intelligence-disabled" };
      } else {
        const payload = creativeIntelligenceJobSchema.parse(job.input_payload);
        if (!payload.sourceId)
          throw new Error("Meta collection job is missing a source.");
        result = await collectMetaAds(payload.sourceId, payload.maxAds);
      }
    } else if (job.job_type === "ANALYZE_DISCOVERED_CREATIVE") {
      if (!isCreativeIntelligenceEnabled()) {
        result = { skipped: "creative-intelligence-disabled" };
      } else {
        const payload = creativeIntelligenceJobSchema.parse(job.input_payload);
        if (!payload.creativeId)
          throw new Error("Creative analysis job is missing a creative.");
        result = await analyzeDiscoveredCreative(payload.creativeId);
      }
    } else if (job.job_type === "FILTER_CREATIVE_ELIGIBILITY") {
      if (!isCreativeIntelligenceEnabled()) {
        result = { skipped: "creative-intelligence-disabled" };
      } else {
        const payload = creativeIntelligenceJobSchema.parse(job.input_payload);
        if (!payload.creativeId)
          throw new Error("Creative eligibility job is missing a creative.");
        result = await filterCreativeEligibility(payload.creativeId);
      }
    } else if (job.job_type === "PROPOSE_CREATIVE_PATTERN") {
      if (!isCreativeIntelligenceEnabled()) {
        result = { skipped: "creative-intelligence-disabled" };
      } else {
        const payload = creativeIntelligenceJobSchema.parse(job.input_payload);
        if (!payload.creativeId)
          throw new Error("Pattern proposal job is missing a creative.");
        result = await proposeCreativePattern(payload.creativeId);
      }
    } else if (job.job_type === "MATCH_PATTERNS_TO_BRAND") {
      if (!isCreativeIntelligenceEnabled()) {
        result = { skipped: "creative-intelligence-disabled" };
      } else {
        const payload = creativeIntelligenceJobSchema.parse(job.input_payload);
        if (!payload.brandId)
          throw new Error("Pattern match job is missing a brand.");
        result = await refreshPatternMatchesForBrand(payload.brandId);
      }
    } else {
      throw new Error(`Unsupported queued job type: ${job.job_type}`);
    }

    const { data: completionRecorded, error } = await database.rpc(
      "complete_generation_job",
      {
        job_id: job.id,
        worker: workerId,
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

    return { ok: true, result };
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
          workerId,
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
      return { ok: false };
    }

    const failure = serializeWorkerError(error);
    const classification = classifyCreativeWorkerFailure({
      jobType: job.job_type,
      code: failure.code,
    });
    console.error("BrandForge job attempt failed", {
      jobId: job.id,
      jobType: job.job_type,
      code: failure.code,
      message: failure.message,
      // CREATIVE_PLANNING often fails at text planning before any image job.
      stageHint: classification.stageHint,
      error: failure.error,
    });
    const { data: failureRecorded, error: failureRecordError } =
      await database.rpc("fail_generation_job", {
        job_id: job.id,
        worker: workerId,
        code: failure.code,
        user_message: classification.userMessage,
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
      await recordTerminalCreativeFailure(database, job);
    }
    return { ok: false };
  } finally {
    clearInterval(heartbeat);
  }
}
