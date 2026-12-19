import "server-only";

import { randomUUID } from "node:crypto";
import { readFile, rm } from "node:fs/promises";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getServerEnvironment } from "@/lib/config/env";
import {
  finalizeCredits,
  reserveCredits,
  reverseCredits,
} from "@/lib/billing/credits";
import type { CreditAction } from "@/lib/billing/credit-costs";
import { SupabaseAssetStorage } from "@/lib/storage/supabase";
import { createVideoCreativeRenderer } from "@/lib/brandforge/video/factory";
import {
  retrieveRunwayTask,
  safeRunwayFailureCode,
  type AiVideoProduct,
  type AiVideoQualityTier,
} from "./runway-provider";
import {
  createOpenRouterImageToVideo,
  downloadOpenRouterVideo,
  estimatedOpenRouterVideoCost,
  retrieveOpenRouterVideoTask,
  safeOpenRouterVideoFailureCode,
  type OpenRouterVideoModel,
} from "./openrouter-provider";

export type { AiVideoProduct, AiVideoQualityTier } from "./runway-provider";
export type { OpenRouterVideoModel } from "./openrouter-provider";

type AiVideoJob = {
  id: string;
  workspace_id: string;
  brand_id: string;
  project_id: string | null;
  source_asset_id: string | null;
  provider: "RUNWAY" | "OPENROUTER";
  provider_model: string;
  provider_task_id: string | null;
  provider_task_url: string | null;
  quality_tier: AiVideoQualityTier;
  product_type: AiVideoProduct;
  prompt_text: string;
  duration_seconds: number;
  ratio: "720:1280";
  credit_reservation_key: string;
  status: string;
};

function creditActionFor(input: {
  qualityTier: AiVideoQualityTier;
  productType: AiVideoProduct;
}): CreditAction {
  if (input.qualityTier === "BETTER")
    return input.productType === "REEL"
      ? "AI_VIDEO_BETTER_REEL"
      : "AI_VIDEO_BETTER_CLIP";
  return input.productType === "REEL"
    ? "AI_VIDEO_STANDARD_REEL"
    : "AI_VIDEO_STANDARD_CLIP";
}

async function failJob(
  job: Pick<AiVideoJob, "id" | "credit_reservation_key">,
  code: string,
  reason: string,
) {
  const admin = createSupabaseAdminClient();
  await admin
    .from("ai_video_jobs")
    .update({
      status: code === "CONTENT_NOT_ELIGIBLE" ? "MODERATED" : "FAILED",
      safe_failure_code: code,
    })
    .eq("id", job.id)
    .not("status", "in", "(SUCCEEDED,FAILED,MODERATED)");
  await reverseCredits(job.credit_reservation_key, reason);
}

async function submitAiVideoJob(job: AiVideoJob) {
  const admin = createSupabaseAdminClient();
  const { data: claimed, error: claimError } = await admin
    .from("ai_video_jobs")
    .update({ status: "SUBMITTING" })
    .eq("id", job.id)
    .eq("status", "QUEUED")
    .select("id")
    .maybeSingle();
  if (claimError) throw claimError;
  if (!claimed) return job;

  try {
    const model: OpenRouterVideoModel = job.provider_model === "alibaba/wan-3.0-prime" ? "WAN_3_0_PRIME" : "WAN_3_0";
    const created = await createOpenRouterImageToVideo({
      model,
      sourceImageUrl: await sourceImageUrl(job),
      promptText: job.prompt_text,
    });
    const { data, error } = await admin
      .from("ai_video_jobs")
      .update({
        status: "PROCESSING",
        provider: "OPENROUTER",
        provider_task_id: created.taskId,
        provider_task_url: created.taskUrl,
        provider_model: created.model,
        duration_seconds: created.durationSeconds,
        ratio: created.ratio,
      })
      .eq("id", job.id)
      .eq("status", "SUBMITTING")
      .select("*")
      .single();
    if (error) throw error;
    return data as AiVideoJob;
  } catch (error) {
    await failJob(
      job,
      safeOpenRouterVideoFailureCode(error),
      "AI video generation could not be started.",
    );
    throw error;
  }
}

async function sourceImageUrl(job: AiVideoJob) {
  if (!job.source_asset_id)
    throw new Error("An approved source image is required for AI video.");
  const admin = createSupabaseAdminClient();
  const { data: asset, error } = await admin
    .from("assets")
    .select("storage_path")
    .eq("id", job.source_asset_id)
    .eq("workspace_id", job.workspace_id)
    .single();
  if (error) throw error;
  return new SupabaseAssetStorage().createSignedUrl({
    path: asset.storage_path,
    expiresIn: 60 * 60,
  });
}

export async function createAiVideoJob(input: {
  workspaceId: string;
  brandId: string;
  projectId?: string | null;
  sourceAssetId: string;
  userId: string;
  promptText: string;
  qualityTier: AiVideoQualityTier;
  model: OpenRouterVideoModel;
  productType: AiVideoProduct;
  idempotencyKey?: string;
}) {
  const modelMatchesTier =
    (input.model === "WAN_3_0" && input.qualityTier === "STANDARD") ||
    (input.model === "WAN_3_0_PRIME" && input.qualityTier === "BETTER");
  if (!modelMatchesTier) throw new Error("Choose a valid Wan video model and credit tier.");
  const admin = createSupabaseAdminClient();
  const idempotencyKey = input.idempotencyKey ?? `ai-video:${randomUUID()}`;
  const { data: existing, error: existingError } = await admin
    .from("ai_video_jobs")
    .select("*")
    .eq("credit_reservation_key", idempotencyKey)
    .maybeSingle();
  if (existingError) throw existingError;
  if (existing) return existing as AiVideoJob;

  const activeStatuses = ["QUEUED", "SUBMITTING", "PROCESSING", "FINALIZING"];
  const { count, error: capacityError } = await admin
    .from("ai_video_jobs")
    .select("id", { count: "exact", head: true })
    .eq("workspace_id", input.workspaceId)
    .in("status", activeStatuses);
  if (capacityError) throw capacityError;
  if ((count ?? 0) >= getServerEnvironment().RUNWAY_JOB_CONCURRENCY)
    throw new Error("An AI video is already being prepared. Please wait for it to finish.");

  const env = getServerEnvironment();
  if (!env.OPENROUTER_API_KEY)
    throw new Error("AI video is not configured. Add OPENROUTER_API_KEY before requesting a Wan video.");
  const durationSeconds = env.OPENROUTER_VIDEO_DURATION_SECONDS;
  await reserveCredits({
    workspaceId: input.workspaceId,
    userId: input.userId,
    action: creditActionFor(input),
    idempotencyKey,
    contentItemId: input.projectId ?? null,
    metadata: {
      provider: "OPENROUTER",
      qualityTier: input.qualityTier,
      model: input.model,
      productType: input.productType,
    },
  });
  const { data: created, error } = await admin
    .from("ai_video_jobs")
    .insert({
      workspace_id: input.workspaceId,
      brand_id: input.brandId,
      project_id: input.projectId ?? null,
      source_asset_id: input.sourceAssetId,
      provider: "OPENROUTER",
      quality_tier: input.qualityTier,
      product_type: input.productType,
      provider_model: input.model === "WAN_3_0" ? "alibaba/wan-3.0" : "alibaba/wan-3.0-prime",
      source_image_url: "stored-source-asset",
      prompt_text: input.promptText,
      duration_seconds: durationSeconds,
      ratio: "720:1280",
      estimated_provider_cost: estimatedOpenRouterVideoCost(input.model, durationSeconds),
      credit_reservation_key: idempotencyKey,
    })
    .select("*")
    .single();
  if (error) {
    await reverseCredits(idempotencyKey, "AI video generation was not queued.");
    throw error;
  }
  return submitAiVideoJob(created as AiVideoJob);
}

async function completeAiVideoJob(job: AiVideoJob, outputUrl: string) {
  const admin = createSupabaseAdminClient();
  const bytes = job.provider === "OPENROUTER"
    ? await downloadOpenRouterVideo(outputUrl)
    : await (async () => {
        const response = await fetch(outputUrl);
        if (!response.ok) throw new Error("The finished video could not be downloaded.");
        return Buffer.from(await response.arrayBuffer());
      })();
  if (!bytes.byteLength) throw new Error("The finished video was empty.");

  const storage = new SupabaseAssetStorage();
  const clipAssetId = randomUUID();
  const clip = await storage.upload({
    workspaceId: job.workspace_id,
    brandId: job.brand_id,
    projectId: job.project_id ?? undefined,
    assetId: clipAssetId,
    kind: "generated",
    bytes,
    mimeType: "video/mp4",
    fileName: ".mp4",
  });
  const { error: clipError } = await admin.from("assets").insert({
    id: clipAssetId,
    workspace_id: job.workspace_id,
    brand_id: job.brand_id,
    type: "GENERATED_VIDEO",
    source: "AI_GENERATED",
    storage_bucket: clip.bucket,
    storage_path: clip.path,
    mime_type: "video/mp4",
    file_size_bytes: bytes.byteLength,
    metadata: { provider: job.provider, model: job.provider_model, jobId: job.id },
  });
  if (clipError) throw clipError;

  let outputAssetId = clipAssetId;
  let outputPath = clip.path;
  if (job.product_type === "REEL") {
    const [{ data: brand, error: brandError }, { data: project, error: projectError }] =
      await Promise.all([
        admin
          .from("brands")
          .select("name,primary_colour,accent_colour")
          .eq("id", job.brand_id)
          .single(),
        job.project_id
          ? admin
              .from("creative_projects")
              .select("title,offer")
              .eq("id", job.project_id)
              .single()
          : Promise.resolve({ data: null, error: null }),
      ]);
    if (brandError || projectError || !brand)
      throw brandError ?? projectError ?? new Error("The video brand was not found.");
    const rendered = await createVideoCreativeRenderer().renderAiVideoReel({
      clipUrl: await storage.createSignedUrl({ path: clip.path, expiresIn: 60 * 60 }),
      durationSeconds: job.duration_seconds,
      fps: 30,
      brandName: brand.name,
      headline: project?.offer ?? project?.title ?? "Make your next move.",
      callToAction: "Learn more",
      primaryColour: brand.primary_colour,
      accentColour: brand.accent_colour,
    });
    try {
      const renderedBytes = await readFile(rendered.path);
      outputAssetId = randomUUID();
      const finalVideo = await storage.upload({
        workspaceId: job.workspace_id,
        brandId: job.brand_id,
        projectId: job.project_id ?? undefined,
        assetId: outputAssetId,
        kind: "final",
        bytes: renderedBytes,
        mimeType: "video/mp4",
        fileName: ".mp4",
      });
      outputPath = finalVideo.path;
      const { error: finalError } = await admin.from("assets").insert({
        id: outputAssetId,
        workspace_id: job.workspace_id,
        brand_id: job.brand_id,
        type: "FINAL_VIDEO",
        source: "RENDERED",
        storage_bucket: finalVideo.bucket,
        storage_path: finalVideo.path,
        mime_type: "video/mp4",
        file_size_bytes: renderedBytes.byteLength,
        metadata: {
          generatedClipAssetId: clipAssetId,
          renderer: "REMOTION",
          jobId: job.id,
        },
      });
      if (finalError) throw finalError;
    } finally {
      await rm(rendered.path, { force: true }).catch(() => undefined);
    }
  }

  const { error: completeError } = await admin
    .from("ai_video_jobs")
    .update({
      status: "SUCCEEDED",
      output_asset_id: outputAssetId,
      output_metadata: {
        generatedClipAssetId: clipAssetId,
        storagePath: outputPath,
        providerTaskId: job.provider_task_id,
      },
      safe_failure_code: null,
    })
    .eq("id", job.id)
    .eq("status", "FINALIZING");
  if (completeError) throw completeError;
  await finalizeCredits(job.credit_reservation_key);
}

export async function pollAiVideoJobs() {
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("ai_video_jobs")
    .select("*")
    .eq("status", "PROCESSING")
    .not("provider_task_id", "is", null)
    .order("created_at", { ascending: true })
    .limit(getServerEnvironment().RUNWAY_JOB_CONCURRENCY);
  if (error) throw error;

  const results: Array<{ id: string; status: string }> = [];
  for (const rawJob of data ?? []) {
    const job = rawJob as AiVideoJob;
    try {
      let succeeded = false;
      let failed = false;
      let outputUrl: string | undefined;
      let failureReason: unknown;
      if (job.provider === "OPENROUTER") {
        const task = await retrieveOpenRouterVideoTask(job.provider_task_url!);
        succeeded = task.status === "completed";
        failed = ["failed", "cancelled", "expired"].includes(task.status);
        outputUrl = task.urls?.[0] ?? task.unsigned_urls?.[0];
        failureReason = task.error ?? task.status;
      } else {
        const task = await retrieveRunwayTask(job.provider_task_id!);
        succeeded = task.status === "SUCCEEDED";
        failed = ["FAILED", "CANCELLED"].includes(task.status);
        outputUrl = task.status === "SUCCEEDED" ? task.output?.[0] : undefined;
        failureReason = task.status === "FAILED" ? task.failureCode ?? task.failure : "cancelled";
      }
      if (succeeded) {
        const { data: claimed, error: claimError } = await admin
          .from("ai_video_jobs")
          .update({ status: "FINALIZING" })
          .eq("id", job.id)
          .eq("status", "PROCESSING")
          .select("id")
          .maybeSingle();
        if (claimError) throw claimError;
        if (!claimed) continue;
        if (!outputUrl) throw new Error("The video provider returned no output.");
        await completeAiVideoJob(job, outputUrl);
        results.push({ id: job.id, status: "SUCCEEDED" });
      } else if (failed) {
        const code = job.provider === "OPENROUTER"
          ? safeOpenRouterVideoFailureCode(failureReason)
          : safeRunwayFailureCode(failureReason);
        await failJob(job, code, "AI video generation did not complete.");
        results.push({ id: job.id, status: code === "CONTENT_NOT_ELIGIBLE" ? "MODERATED" : "FAILED" });
      } else {
        results.push({ id: job.id, status: "PROCESSING" });
      }
    } catch (error) {
      await failJob(
        job,
        job.provider === "OPENROUTER" ? safeOpenRouterVideoFailureCode(error) : safeRunwayFailureCode(error),
        "AI video generation did not complete.",
      );
      results.push({ id: job.id, status: "FAILED" });
    }
  }
  return results;
}
