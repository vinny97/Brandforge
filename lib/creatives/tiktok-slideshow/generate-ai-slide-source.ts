import "server-only";
import { randomUUID } from "node:crypto";
import { resolveProductionImageProviderChain } from "@/lib/ai-image/providers/production-adapters";
import {
  generateProductionImage,
  validateProductionImageProviderConfig,
} from "@/lib/ai-image/providers/production-router";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { SupabaseAssetStorage } from "@/lib/storage/supabase";
import type { TikTokSlideshowSlideStrategy } from "./types";

export async function generateTikTokSlideAiSource(input: {
  workspaceId: string;
  brandId: string;
  projectId: string;
  creativeStrategyId: string;
  slide: TikTokSlideshowSlideStrategy;
  idempotencyKey: string;
  primaryProvider: "riverflow" | "openai" | "gemini" | "comfyui";
  fallbackProvider?: "riverflow" | "openai" | "gemini" | "comfyui";
}) {
  const admin = createSupabaseAdminClient();
  const [primary, ...fallbacks] = resolveProductionImageProviderChain({
    primary: input.primaryProvider,
    fallback: input.fallbackProvider,
  });
  if (!primary) throw new Error("No production image provider is configured.");
  validateProductionImageProviderConfig({
    primary: primary.name,
    providers: [primary, ...fallbacks].map((item) => item.name),
    riverflowModel: process.env.RIVERFLOW_STANDARD_MODEL,
    openRouterApiKey: process.env.OPENROUTER_API_KEY,
    openAiApiKey: process.env.OPENAI_API_KEY,
    geminiApiKey: process.env.GOOGLE_API_KEY || process.env.GEMINI_API_KEY,
    comfyUiApiUrl: process.env.COMFYUI_API_URL,
  });
  const { data: existingAsset, error: existingAssetError } = await admin
    .from("assets")
    .select("id,metadata")
    .eq("workspace_id", input.workspaceId)
    .eq("brand_id", input.brandId)
    .eq("metadata->>slideshowSourceIdempotencyKey", input.idempotencyKey)
    .maybeSingle();
  if (existingAssetError) throw existingAssetError;
  if (existingAsset) {
    const metadata =
      existingAsset.metadata && typeof existingAsset.metadata === "object"
        ? (existingAsset.metadata as Record<string, unknown>)
        : {};
    return {
      assetId: existingAsset.id,
      generationId: String(metadata.generationId ?? ""),
      provider: String(metadata.provider ?? input.primaryProvider),
      providerModel: String(metadata.model ?? "unknown"),
    };
  }
  const { data: existingJob, error: existingJobError } = await admin
    .from("generation_jobs")
    .select("id,attempt_count")
    .eq("idempotency_key", input.idempotencyKey)
    .maybeSingle();
  if (existingJobError) throw existingJobError;
  const jobResult = existingJob
    ? await admin
        .from("generation_jobs")
        .update({
          status: "PROCESSING",
          attempt_count: (existingJob.attempt_count ?? 0) + 1,
          started_at: new Date().toISOString(),
          completed_at: null,
          error_code: null,
          user_error_message: null,
          internal_error_message: null,
        })
        .eq("id", existingJob.id)
        .select("id")
        .single()
    : await admin
        .from("generation_jobs")
        .insert({
          workspace_id: input.workspaceId,
          project_id: input.projectId,
          job_type: "IMAGE_GENERATION",
          status: "PROCESSING",
          idempotency_key: input.idempotencyKey,
          attempt_count: 1,
          started_at: new Date().toISOString(),
        })
        .select("id")
        .single();
  const { data: job, error: jobError } = jobResult;
  if (jobError) throw jobError;
  try {
    const generated = await generateProductionImage({
      request: {
        workspaceId: input.workspaceId,
        brandId: input.brandId,
        prompt: [
          "Create a vertical 9:16 supporting illustration for one TikTok Slideshow slide.",
          `Slide message: ${input.slide.message}.`,
          `Visual intent: ${input.slide.visualIntent}`,
          "Leave calm negative space for BrandForge to add the slide text later.",
        ].join(" "),
        restrictions: [
          "Do not add text, letters, numbers, logos or watermarks.",
          "Do not invent products, interfaces, screenshots, testimonials, statistics or business results.",
          "Do not make the generated image look like factual evidence.",
        ],
        width: 1080,
        height: 1920,
        aspectRatio: "9:16",
        purpose: "illustration",
        idempotencyKey: input.idempotencyKey,
      },
      primary,
      fallbacks,
    });
    const assetId = randomUUID();
    const stored = await new SupabaseAssetStorage().upload({
      workspaceId: input.workspaceId,
      projectId: input.projectId,
      assetId,
      kind: "generated",
      bytes: generated.imageBuffer,
      mimeType: generated.mimeType,
      fileName: ".png",
    });
    const { error: assetError } = await admin.from("assets").insert({
      id: assetId,
      workspace_id: input.workspaceId,
      brand_id: input.brandId,
      type: "GENERATED_IMAGE",
      source: "AI_GENERATED",
      storage_bucket: stored.bucket,
      storage_path: stored.path,
      mime_type: generated.mimeType,
      width: generated.width,
      height: generated.height,
      file_size_bytes: generated.imageBuffer.byteLength,
      approval_status: "PENDING",
      eligibility_status: "NEEDS_REVIEW",
      metadata: {
        provider: generated.provider,
        model: generated.providerModel,
        creativeStrategyId: input.creativeStrategyId,
        generationId: job.id,
        slideshowSourceIdempotencyKey: input.idempotencyKey,
        slideshowSlideIndex: input.slide.index,
        purpose: "TIKTOK_SLIDESHOW_SUPPORTING_VISUAL",
        latencyMs: generated.latencyMs,
        ...generated.metadata,
      },
    });
    if (assetError) throw assetError;
    await admin
      .from("generation_jobs")
      .update({
        status: "SUCCEEDED",
        completed_at: new Date().toISOString(),
      })
      .eq("id", job.id);
    return {
      assetId,
      generationId: job.id,
      provider: generated.provider,
      providerModel: generated.providerModel,
    };
  } catch (error) {
    await admin
      .from("generation_jobs")
      .update({
        status: "FAILED",
        error_code: "TIKTOK_SLIDE_SOURCE_FAILED",
        user_error_message:
          "BrandForge could not create one of the slideshow visuals.",
        internal_error_message:
          error instanceof Error ? error.message : "Unknown generation error",
        completed_at: new Date().toISOString(),
      })
      .eq("id", job.id);
    throw error;
  }
}
