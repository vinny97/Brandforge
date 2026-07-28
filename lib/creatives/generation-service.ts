import "server-only";
import { randomUUID } from "node:crypto";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getServerEnvironment } from "@/lib/config/env";
import { BrandNotReadyError } from "@/lib/domain/errors";
import { generatedCreativeBriefSchema } from "@/lib/domain/schemas";
import type { GeneratedCreativeBrief } from "@/lib/domain/types";
import { requireWorkspaceAccess } from "@/lib/auth/workspace-access";
import { createCreativeProviders } from "@/lib/ai/providers";
import { TemplateStaticCreativeRenderer } from "@/lib/rendering/renderer";
import { SupabaseAssetStorage } from "@/lib/storage/supabase";
import { SupabaseCreativeRepository } from "@/lib/repositories/supabase";
import { assertWithinGenerationLimit } from "@/lib/domain/policies";
import { ensureSocialPostForVersion } from "@/lib/content/post-service";
import { ensureCampaignSocialPostForVersion } from "@/lib/campaigns/post-service";
import { BrandService } from "@/lib/brand-knowledge/brand-service";
import { isBrandKnowledgeV2Enabled } from "@/lib/config/features";

type GenerateMode =
  | "INITIAL"
  | "EDIT"
  | "REGENERATE_COPY"
  | "REGENERATE_VISUAL"
  | "REGENERATE_ALL"
  | "RESTORE";

async function enforceGenerationLimit(workspaceId: string, eventType: string) {
  const env = getServerEnvironment();
  const limit =
    eventType === "FULL_GENERATION"
      ? env.DAILY_FULL_GENERATION_LIMIT
      : eventType === "COPY_REGENERATION"
        ? env.DAILY_COPY_REGENERATION_LIMIT
        : env.DAILY_VISUAL_REGENERATION_LIMIT;
  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);
  const { count, error } = await createSupabaseAdminClient()
    .from("usage_events")
    .select("id", { count: "exact", head: true })
    .eq("workspace_id", workspaceId)
    .eq("event_type", eventType)
    .gte("created_at", start.toISOString());
  if (error) throw error;
  assertWithinGenerationLimit(count ?? 0, limit);
}

async function fetchAsset(path: string) {
  const bucket = getServerEnvironment().SUPABASE_ASSET_BUCKET;
  const { data, error } = await createSupabaseAdminClient()
    .storage.from(bucket)
    .download(path);
  if (error) throw error;
  return Buffer.from(await data.arrayBuffer());
}

export async function runCreativeGeneration(input: {
  projectId: string;
  userId: string;
  mode: GenerateMode;
  idempotencyKey?: string;
  existingJobId?: string;
  editedBrief?: GeneratedCreativeBrief;
  restoreVersionId?: string;
  campaignExecutionSlotId?: string;
}) {
  const admin = createSupabaseAdminClient();
  const { data: project, error: projectError } = await admin
    .from("creative_projects")
    .select("*")
    .eq("id", input.projectId)
    .single();
  if (projectError) throw projectError;
  await requireWorkspaceAccess(input.userId, project.workspace_id, [
    "OWNER",
    "ADMIN",
    "EDITOR",
  ]);

  const { data: brand, error: brandError } = await admin
    .from("brands")
    .select("*")
    .eq("id", project.brand_id)
    .eq("workspace_id", project.workspace_id)
    .single();
  if (brandError) throw brandError;
  if (!["REVIEW_REQUIRED", "COMPLETE"].includes(brand.onboarding_status))
    throw new BrandNotReadyError();
  const brandKnowledge = isBrandKnowledgeV2Enabled()
    ? await new BrandService(admin).getBrandKnowledge(brand.id)
    : undefined;

  const eventType =
    input.mode === "REGENERATE_COPY"
      ? "COPY_REGENERATION"
      : input.mode === "REGENERATE_VISUAL"
        ? "VISUAL_REGENERATION"
        : input.mode === "INITIAL" || input.mode === "REGENERATE_ALL"
          ? "FULL_GENERATION"
          : null;
  if (eventType) await enforceGenerationLimit(project.workspace_id, eventType);

  const idempotencyKey =
    input.idempotencyKey ?? `${project.id}:${input.mode}:${randomUUID()}`;
  const jobResult = input.existingJobId
    ? await admin
        .from("generation_jobs")
        .select("*")
        .eq("id", input.existingJobId)
        .eq("project_id", project.id)
        .single()
    : await admin
        .from("generation_jobs")
        .insert({
          workspace_id: project.workspace_id,
          project_id: project.id,
          job_type: "CREATIVE_PLANNING",
          status: "PROCESSING",
          idempotency_key: idempotencyKey,
          attempt_count: 1,
          started_at: new Date().toISOString(),
        })
        .select("*")
        .single();
  if (jobResult.error) throw jobResult.error;
  const job = jobResult.data;
  const effectiveIdempotencyKey = job.idempotency_key ?? idempotencyKey;

  try {
    const versionsResult = await admin
      .from("creative_versions")
      .select("*")
      .eq("project_id", project.id)
      .order("version_number", { ascending: false })
      .limit(1);
    const previous = versionsResult.data?.[0];
    const providers = createCreativeProviders();
    let imageProvider =
      previous?.generation_provider ??
      (getServerEnvironment().AI_MOCK_MODE === "true"
        ? "brandforge-mock"
        : "openai");
    let imageModel =
      previous?.image_model ?? getServerEnvironment().OPENAI_IMAGE_MODEL;
    await admin
      .from("creative_projects")
      .update({ status: "PLANNING" })
      .eq("id", project.id);

    let brief: GeneratedCreativeBrief;
    if (input.mode === "EDIT" && input.editedBrief)
      brief = generatedCreativeBriefSchema.parse(input.editedBrief);
    else if (input.mode === "RESTORE" && input.restoreVersionId) {
      const { data: restored, error } = await admin
        .from("creative_versions")
        .select("creative_brief")
        .eq("id", input.restoreVersionId)
        .eq("project_id", project.id)
        .single();
      if (error) throw error;
      brief = generatedCreativeBriefSchema.parse(restored.creative_brief);
    } else if (input.mode === "REGENERATE_VISUAL" && previous)
      brief = generatedCreativeBriefSchema.parse(previous.creative_brief);
    else if (input.mode === "REGENERATE_COPY" && previous)
      brief = await providers.intelligence.regenerateCopy({
        brand,
        brandKnowledge,
        previous: generatedCreativeBriefSchema.parse(previous.creative_brief),
      });
    else
      brief = await providers.intelligence.generateCreativeBrief({
        brand,
        brandKnowledge,
        objective: project.objective,
        offer: project.offer ?? project.title,
        audience: project.audience_override ?? undefined,
        additionalInstructions: project.additional_instructions ?? undefined,
      });

    let sourceAssetId: string;
    let sourceImage: Buffer;
    if (
      (input.mode === "EDIT" ||
        input.mode === "REGENERATE_COPY" ||
        input.mode === "RESTORE") &&
      previous?.source_image_asset_id
    ) {
      const { data: sourceAsset, error } = await admin
        .from("assets")
        .select("storage_path")
        .eq("id", previous.source_image_asset_id)
        .single();
      if (error) throw error;
      sourceAssetId = previous.source_image_asset_id;
      sourceImage = await fetchAsset(sourceAsset.storage_path);
    } else {
      await admin
        .from("creative_projects")
        .update({ status: "GENERATING_IMAGE" })
        .eq("id", project.id);
      const generated = await providers.image.generateImage({
        brief,
        format: project.output_format,
        colours: [brand.primary_colour, brand.accent_colour],
      });
      imageProvider = generated.provider;
      imageModel = generated.model;
      sourceAssetId = randomUUID();
      const storage = new SupabaseAssetStorage();
      const stored = await storage.upload({
        workspaceId: project.workspace_id,
        projectId: project.id,
        assetId: sourceAssetId,
        kind: "generated",
        bytes: generated.bytes,
        mimeType: generated.mimeType,
        fileName: ".png",
      });
      const { error } = await admin.from("assets").insert({
        id: sourceAssetId,
        workspace_id: project.workspace_id,
        brand_id: brand.id,
        type: "GENERATED_IMAGE",
        source: "AI_GENERATED",
        storage_bucket: stored.bucket,
        storage_path: stored.path,
        mime_type: generated.mimeType,
        width: generated.width,
        height: generated.height,
        file_size_bytes: generated.bytes.byteLength,
        metadata: generated.metadata ?? {},
      });
      if (error) throw error;
      sourceImage = generated.bytes;
    }

    await admin
      .from("creative_projects")
      .update({ status: "RENDERING" })
      .eq("id", project.id);
    let logo: Buffer | undefined;
    if (brand.logo_asset_id) {
      const { data: logoAsset } = await admin
        .from("assets")
        .select("storage_path")
        .eq("id", brand.logo_asset_id)
        .eq("workspace_id", project.workspace_id)
        .maybeSingle();
      if (logoAsset?.storage_path)
        logo = await fetchAsset(logoAsset.storage_path);
    }
    const rendered = await new TemplateStaticCreativeRenderer().render({
      brand,
      brief,
      sourceImage,
      logo,
      outputFormat: project.output_format,
      options: {
        templateKey: brief.templateFamily,
        logoVisible: true,
        textAlignment: "left",
        focalPosition: "center",
      },
    });
    const finalAssetId = randomUUID();
    const storage = new SupabaseAssetStorage();
    const finalStored = await storage.upload({
      workspaceId: project.workspace_id,
      projectId: project.id,
      assetId: finalAssetId,
      kind: "final",
      bytes: rendered.bytes,
      mimeType: rendered.mimeType,
      fileName: ".png",
    });
    const { error: assetError } = await admin.from("assets").insert({
      id: finalAssetId,
      workspace_id: project.workspace_id,
      brand_id: brand.id,
      type: "FINAL_CREATIVE",
      source: "RENDERED",
      storage_bucket: finalStored.bucket,
      storage_path: finalStored.path,
      mime_type: rendered.mimeType,
      width: rendered.width,
      height: rendered.height,
      file_size_bytes: rendered.bytes.byteLength,
      metadata: { templateKey: brief.templateFamily },
    });
    if (assetError) throw assetError;

    const versionNumber =
      await new SupabaseCreativeRepository().nextVersionNumber(project.id);
    const { data: createdVersion, error: versionError } = await admin
      .from("creative_versions")
      .insert({
        project_id: project.id,
        version_number: versionNumber,
        change_type: input.mode,
        headline: brief.headline,
        supporting_copy: brief.supportingCopy,
        call_to_action: brief.callToAction,
        caption: brief.caption,
        hashtags: brief.hashtags,
        creative_brief: brief,
        template_key: brief.templateFamily,
        render_options: {
          logoVisible: true,
          textAlignment: "left",
          focalPosition: "center",
        },
        source_image_asset_id: sourceAssetId,
        final_asset_id: finalAssetId,
        generation_provider: imageProvider,
        text_model: getServerEnvironment().OPENAI_TEXT_MODEL,
        image_model: imageModel,
        image_prompt: brief.imagePrompt,
        generation_metadata: { idempotencyKey: effectiveIdempotencyKey },
        created_by_user_id: input.userId,
      })
      .select("id")
      .single();
    if (versionError) throw versionError;

    if (input.campaignExecutionSlotId) {
      await ensureCampaignSocialPostForVersion({
        slotId: input.campaignExecutionSlotId,
        projectId: project.id,
        versionId: createdVersion.id,
        caption: brief.caption,
        hashtags: brief.hashtags,
        userId: input.userId,
      });
    } else {
      await ensureSocialPostForVersion({
        workspaceId: project.workspace_id,
        projectId: project.id,
        versionId: createdVersion.id,
        caption: brief.caption,
        hashtags: brief.hashtags,
        userId: input.userId,
      });
    }

    if (eventType)
      await admin.from("usage_events").insert({
        workspace_id: project.workspace_id,
        user_id: input.userId,
        project_id: project.id,
        event_type: eventType,
        provider: imageProvider,
        quantity: 1,
      });
    await admin
      .from("creative_projects")
      .update({ status: "READY" })
      .eq("id", project.id);
    if (project.campaign_id)
      await admin
        .from("campaign_items")
        .update({ status: "READY" })
        .eq("project_id", project.id);
    if (input.mode !== "INITIAL")
      await admin.from("brand_learning_events").insert({
        brand_id: brand.id,
        project_id: project.id,
        creative_version_id: createdVersion.id,
        event_type:
          input.mode === "EDIT" || input.mode === "RESTORE"
            ? "EDITED"
            : "REGENERATED",
        before_value: previous?.creative_brief ?? null,
        after_value: brief,
        metadata: { mode: input.mode },
        created_by_user_id: input.userId,
      });
    await admin.from("notifications").insert({
      workspace_id: project.workspace_id,
      user_id: input.userId,
      notification_type: "CREATIVE_READY",
      title: "Creative ready for review",
      message: project.title,
      action_url: `/app/projects/${project.id}`,
    });
    if (!input.existingJobId)
      await admin
        .from("generation_jobs")
        .update({ status: "SUCCEEDED", completed_at: new Date().toISOString() })
        .eq("id", job.id);
    return { versionNumber };
  } catch (error) {
    console.error("BrandForge generation failed", {
      projectId: project.id,
      jobId: job.id,
      error,
    });
    await admin
      .from("creative_projects")
      .update({ status: "FAILED" })
      .eq("id", project.id);
    if (project.campaign_id)
      await admin
        .from("campaign_items")
        .update({ status: "FAILED" })
        .eq("project_id", project.id);
    if (input.campaignExecutionSlotId)
      await admin
        .from("campaign_execution_slots")
        .update({
          status: "FAILED",
          failure_code:
            error instanceof Error ? error.name : "GENERATION_FAILED",
        })
        .eq("id", input.campaignExecutionSlotId)
        .eq("project_id", project.id);
    if (!input.existingJobId)
      await admin
        .from("generation_jobs")
        .update({
          status: "FAILED",
          error_code: error instanceof Error ? error.name : "UNKNOWN",
          user_error_message:
            error instanceof Error
              ? error.message
              : "The creative could not be completed.",
          internal_error_message:
            error instanceof Error
              ? error.stack?.slice(0, 3000)
              : "Unknown error",
          completed_at: new Date().toISOString(),
        })
        .eq("id", job.id);
    throw error;
  }
}
