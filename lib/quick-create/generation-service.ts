import "server-only";

import { createAiVideoJob } from "@/lib/ai-video/ai-video-service";
import {
  createAiMediaVideo,
  pollAiMediaVideoGeneration,
} from "@/lib/ai-media/video-service";
import {
  VIDEO_GENERATION_MODEL_KEYS,
  type VideoGenerationModelKey,
} from "@/lib/ai-media/types";
import { requireWorkspaceAccess } from "@/lib/auth/workspace-access";
import { createGenerationExecution } from "@/lib/content-generation/execution";
import { generatedCreativeBriefSchema } from "@/lib/domain/schemas";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { SupabaseAssetStorage } from "@/lib/storage/supabase";
import { runOriginalityCheck } from "@/lib/creative-intelligence/service";

export async function confirmQuickCreateProposal(input: {
  proposalId: string;
  userId: string;
}) {
  const database = createSupabaseAdminClient();
  const { data: proposal, error } = await database
    .from("quick_create_proposals")
    .select("*")
    .eq("id", input.proposalId)
    .eq("created_by_user_id", input.userId)
    .maybeSingle();
  if (error) throw error;
  if (!proposal)
    throw new Error("This Quick Create plan is no longer available.");
  await requireWorkspaceAccess(input.userId, proposal.workspace_id, [
    "OWNER",
    "ADMIN",
    "EDITOR",
  ]);
  if (
    proposal.status === "CONSUMED" &&
    proposal.project_id &&
    proposal.generation_job_id
  )
    return {
      projectId: proposal.project_id,
      generationJobId: proposal.generation_job_id,
    };
  if (
    proposal.status !== "ACTIVE" ||
    new Date(proposal.expires_at).getTime() <= Date.now()
  )
    throw new Error(
      "This plan has expired. Review your post and plan it again.",
    );

  const brief = generatedCreativeBriefSchema.parse(proposal.creative_brief);
  const context = (proposal.context ?? {}) as {
    campaignId?: string;
    opportunityId?: string;
  };
  const { data: project, error: projectError } = await database
    .from("creative_projects")
    .insert({
      workspace_id: proposal.workspace_id,
      brand_id: proposal.brand_id,
      title: proposal.prompt.slice(0, 80),
      objective: brief.objective,
      offer: proposal.prompt,
      output_format: proposal.output_format,
      creative_type:
        proposal.requested_format === "SLIDESHOW"
          ? "TIKTOK_SLIDESHOW"
          : proposal.requested_format === "CAROUSEL"
            ? "CAROUSEL"
            : proposal.requested_format === "REEL"
              ? "SHORT_REEL"
              : "IMAGE_POST",
      platform:
        proposal.requested_format === "SLIDESHOW" ? "TIKTOK" : "INSTAGRAM",
      platform_output_format:
        proposal.requested_format === "SLIDESHOW"
          ? "tiktok_slideshow"
          : proposal.requested_format === "CAROUSEL"
            ? "instagram_carousel"
            : proposal.requested_format === "REEL"
              ? "reel"
              : "single_image",
      status: "DRAFT",
      campaign_id: context.campaignId ?? null,
      opportunity_id: context.opportunityId ?? null,
      slideshow_visual_override:
        proposal.visual_preference_override ?? "workspace_default",
      created_by_user_id: input.userId,
    })
    .select("id")
    .single();
  if (projectError) throw projectError;

  if (proposal.creative_pattern_id) {
    const originality = await runOriginalityCheck({
      workspaceId: proposal.workspace_id,
      brandId: proposal.brand_id,
      projectId: project.id,
      patternId: proposal.creative_pattern_id,
      generatedHeadline: brief.headline,
      generatedCopy: [brief.headline, brief.supportingCopy, brief.caption]
        .filter(Boolean)
        .join(" "),
      generatedVisualSignals: [
        proposal.template_id ?? "",
        proposal.requested_format ?? "",
        proposal.output_format ?? "",
        brief.visualConcept ?? "",
        brief.imageSubject ?? "",
      ].filter(Boolean),
    });
    if (!originality.passed) {
      await database
        .from("creative_projects")
        .delete()
        .eq("id", project.id)
        .eq("workspace_id", proposal.workspace_id);
      const factualIssue = originality.unsupportedClaims?.length
        ? " unsupported claims,"
        : "";
      throw new Error(
        `BrandForge stopped this draft because of${factualIssue} originality or factual QA. Try again for a fresh, brand-safe version.`,
      );
    }
  }

  const proposalContext =
    proposal.context && typeof proposal.context === "object"
      ? (proposal.context as Record<string, unknown>)
      : {};
  let queued: Awaited<ReturnType<typeof createGenerationExecution>>;
  try {
    queued = await createGenerationExecution({
      projectId: project.id,
      workspaceId: proposal.workspace_id,
      brandId: proposal.brand_id,
      userId: input.userId,
      mode: "MANUAL",
      idempotencyKey: `quick-create:${proposal.id}:initial`,
      creditAction: ["CAROUSEL", "SLIDESHOW"].includes(
        proposal.requested_format,
      )
        ? "CAROUSEL_GENERATION"
        : undefined,
      conceptCount: Array.isArray(proposalContext.concepts)
        ? proposalContext.concepts.length
        : 1,
      renderCount: 1,
      selectedConceptId:
        typeof proposalContext.selectedConceptId === "string"
          ? proposalContext.selectedConceptId
          : undefined,
      deferredAiMedia: proposalContext.deferredAiMedia !== false,
      metadata: {
        proposalId: proposal.id,
        compareThreeConcepts: Boolean(proposalContext.compareThreeConcepts),
        creativePatternId: proposal.creative_pattern_id ?? null,
      },
      payload: {
        mode: "INITIAL",
        editedBrief: brief,
        requestedTemplateId: proposal.template_id,
        requestedSourceAssetId: proposal.selected_asset_ids?.[0],
        requestedImageModel:
          typeof proposalContext.adminImageModel === "string"
            ? proposalContext.adminImageModel
            : undefined,
        requestedSlideshowTemplateId:
          typeof proposalContext.slideshowTemplateId === "string"
            ? proposalContext.slideshowTemplateId
            : undefined,
        requestedSlideshowVisualMode:
          typeof proposalContext.slideshowVisualMode === "string"
            ? (proposalContext.slideshowVisualMode as
                | "native_tiktok"
                | "branded_editorial"
                | "bold_contrast"
                | "product_showcase")
            : undefined,
      },
    });
  } catch (queueError) {
    await database
      .from("creative_projects")
      .delete()
      .eq("id", project.id)
      .eq("workspace_id", proposal.workspace_id);
    throw queueError;
  }

  const proposalUpdate = await database
    .from("quick_create_proposals")
    .update({
      status: "CONSUMED",
      project_id: project.id,
      generation_job_id: queued.jobId,
    })
    .eq("id", proposal.id)
    .eq("status", "ACTIVE");
  if (proposalUpdate.error) throw proposalUpdate.error;
  if (proposal.creative_pattern_id) {
    const { error: patternUsageError } = await database
      .from("creative_pattern_usages")
      .insert({
        workspace_id: proposal.workspace_id,
        brand_id: proposal.brand_id,
        creative_pattern_id: proposal.creative_pattern_id,
        project_id: project.id,
        outcome: "GENERATED",
      });
    if (patternUsageError) throw patternUsageError;
  }
  if (context.opportunityId) {
    const { error: statusError } = await database
      .from("opportunities")
      .update({ status: "GENERATED", generated_project_id: project.id })
      .eq("id", context.opportunityId)
      .eq("brand_id", proposal.brand_id)
      .in("status", ["NEW", "VIEWED"]);
    if (statusError) throw statusError;
    const { error: opportunityEventError } = await database
      .from("usage_events")
      .insert({
        workspace_id: proposal.workspace_id,
        user_id: input.userId,
        project_id: project.id,
        event_type: "OPPORTUNITY_GENERATED",
        quantity: 1,
        metadata: {
          brand_id: proposal.brand_id,
          opportunity_id: context.opportunityId,
          project_id: project.id,
          source: "QUICK_CREATE",
        },
      });
    if (opportunityEventError) throw opportunityEventError;
  }
  const event = await database.from("usage_events").insert({
    workspace_id: proposal.workspace_id,
    user_id: input.userId,
    project_id: project.id,
    event_type: "QUICK_CREATE_GENERATION_CONFIRMED",
    quantity: 1,
    metadata: {
      source: proposal.source,
      format:
        proposal.requested_format === "AUTO"
          ? "IMAGE"
          : proposal.requested_format,
      platform: proposal.platform,
      selected_asset_count: proposal.selected_asset_ids?.length ?? 0,
      estimated_credits: proposal.estimated_credits,
    },
  });
  if (event.error) throw event.error;
  return { projectId: project.id, generationJobId: queued.jobId };
}

function customerStage(projectStatus: string) {
  if (projectStatus === "PLANNING") return "Writing your final copy";
  if (projectStatus === "GENERATING_IMAGE") return "Preparing your media";
  if (projectStatus === "RENDERING") return "Building your design";
  if (projectStatus === "READY") return "Checking the result";
  return "Preparing your creative";
}

export async function getQuickCreateGenerationStatus(input: {
  userId: string;
  proposalId: string;
  projectId: string;
  generationJobId: string;
}) {
  const database = createSupabaseAdminClient();
  const { data: proposal, error: proposalError } = await database
    .from("quick_create_proposals")
    .select("workspace_id,brand_id,project_id,prompt,requested_format,context")
    .eq("id", input.proposalId)
    .eq("created_by_user_id", input.userId)
    .maybeSingle();
  if (proposalError) throw proposalError;
  if (!proposal || proposal.project_id !== input.projectId)
    throw new Error("This generated post is no longer available.");
  await requireWorkspaceAccess(input.userId, proposal.workspace_id);

  const [
    { data: project, error: projectError },
    { data: job, error: jobError },
  ] = await Promise.all([
    database
      .from("creative_projects")
      .select("id,status,creative_type")
      .eq("id", input.projectId)
      .eq("workspace_id", proposal.workspace_id)
      .maybeSingle(),
    database
      .from("generation_jobs")
      .select("id,status,user_error_message")
      .eq("id", input.generationJobId)
      .eq("project_id", input.projectId)
      .eq("workspace_id", proposal.workspace_id)
      .maybeSingle(),
  ]);
  if (projectError) throw projectError;
  if (jobError) throw jobError;
  if (!project || !job)
    throw new Error("BrandForge could not find this generation job.");
  // A project can temporarily be marked failed while the worker is retrying.
  // The job status is authoritative for the customer-facing terminal state.
  if (job.status === "FAILED")
    return {
      status: "FAILED" as const,
      stage: "Generation stopped",
      message:
        job.user_error_message ??
        "BrandForge could not complete this creative. Your plan is still available.",
    };
  if (project.status !== "READY" || job.status !== "SUCCEEDED")
    return {
      status: "GENERATING" as const,
      stage: customerStage(project.status),
    };

  const { data: version, error: versionError } = await database
    .from("creative_versions")
    .select(
      "id,version_number,headline,supporting_copy,call_to_action,caption,hashtags,source_image_asset_id,final_asset_id,output_asset_ids,assets!creative_versions_final_asset_id_fkey(storage_path)",
    )
    .eq("project_id", project.id)
    .order("version_number", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (versionError) throw versionError;
  if (!version)
    return { status: "GENERATING" as const, stage: "Checking the result" };
  const relation = Array.isArray(version.assets)
    ? version.assets[0]
    : version.assets;
  if (!relation?.storage_path)
    return { status: "GENERATING" as const, stage: "Checking the result" };
  const imageUrl = await new SupabaseAssetStorage().createSignedUrl({
    path: relation.storage_path,
    expiresIn: 900,
  });
  let mediaType: "IMAGE" | "CAROUSEL" | "VIDEO" = "IMAGE";
  let carouselSlideUrls: string[] | undefined;
  let carouselSlides:
    | Array<{
        id: string;
        slideNumber: number;
        sourceType: string;
        sourceAssetId?: string;
      }>
    | undefined;
  let videoUrl: string | undefined;
  if (["CAROUSEL", "SLIDESHOW"].includes(proposal.requested_format)) {
    const { data: slides, error: slidesError } = await database
      .from("carousel_slides")
      .select(
        "id,slide_number,rendered_asset_id,source_asset_id,selected_source_type,slide_type",
      )
      .eq("creative_version_id", version.id)
      .order("slide_number", { ascending: true });
    if (slidesError) throw slidesError;
    const slideAssetIds = (slides ?? [])
      .map((slide) => slide.rendered_asset_id)
      .filter((id): id is string => Boolean(id));
    if (slideAssetIds.length < 3)
      return { status: "GENERATING" as const, stage: "Finishing the slides" };
    const { data: slideAssets, error: slideAssetsError } = await database
      .from("assets")
      .select("id,storage_path")
      .in("id", slideAssetIds)
      .eq("workspace_id", proposal.workspace_id);
    if (slideAssetsError) throw slideAssetsError;
    const pathById = new Map(
      (slideAssets ?? []).map((asset) => [asset.id, asset.storage_path]),
    );
    carouselSlideUrls = await Promise.all(
      slideAssetIds.map((assetId) => {
        const path = pathById.get(assetId);
        if (!path) throw new Error("A carousel slide is unavailable.");
        return new SupabaseAssetStorage().createSignedUrl({
          path,
          expiresIn: 900,
        });
      }),
    );
    carouselSlides = (slides ?? []).map((slide) => ({
      id: slide.id,
      slideNumber: slide.slide_number,
      sourceType:
        slide.selected_source_type ??
        (slide.source_asset_id ? "brand_asset" : "structured_visual"),
      sourceAssetId: slide.source_asset_id ?? undefined,
    }));
    mediaType = "CAROUSEL";
  } else if (proposal.requested_format === "REEL") {
    const proposalContext =
      proposal.context && typeof proposal.context === "object"
        ? (proposal.context as Record<string, unknown>)
        : {};
    const adminVideoModel =
      typeof proposalContext.adminVideoModel === "string"
        ? proposalContext.adminVideoModel
        : undefined;
    const aiMediaModelKey = adminVideoModel?.startsWith("ai-media:")
      ? (adminVideoModel.slice("ai-media:".length) as VideoGenerationModelKey)
      : undefined;

    if (
      aiMediaModelKey &&
      VIDEO_GENERATION_MODEL_KEYS.includes(aiMediaModelKey)
    ) {
      const idempotencyKey = `quick-create-reel:${input.proposalId}`;
      const { data: existingMediaGen, error: existingMediaErr } =
        await database
          .from("ai_media_generations")
          .select("id,status")
          .eq("workspace_id", proposal.workspace_id)
          .eq("idempotency_key", idempotencyKey)
          .maybeSingle();
      if (existingMediaErr) throw existingMediaErr;

      if (!existingMediaGen) {
        if (!version.final_asset_id)
          return {
            status: "GENERATING" as const,
            stage: "Preparing the Reel source",
          };
        await createAiMediaVideo({
          workspaceId: proposal.workspace_id,
          brandId: proposal.brand_id,
          userId: input.userId,
          modelKey: aiMediaModelKey,
          mode: "image_to_video",
          prompt: [
            "Create a polished, natural vertical Instagram Reel from this branded image.",
            `Keep the focus on: ${version.headline || proposal.prompt}.`,
            "Preserve the brand and subject, avoid distorted text, and use gentle camera motion.",
          ].join(" "),
          aspectRatio: "9:16",
          sourceAssetId: version.final_asset_id,
          idempotencyKey,
        });
        return { status: "GENERATING" as const, stage: "Creating your Reel" };
      }

      const polled = await pollAiMediaVideoGeneration({
        generationId: existingMediaGen.id,
        workspaceId: proposal.workspace_id,
      });
      if (
        polled.generation.status === "FAILED" ||
        polled.generation.status === "CANCELLED"
      )
        return {
          status: "FAILED" as const,
          stage: "Reel generation stopped",
          message:
            polled.generation.error_message ||
            "BrandForge could not complete this Reel. Try another model or image.",
        };
      if (polled.generation.status !== "SUCCEEDED" || !polled.signedUrl)
        return { status: "GENERATING" as const, stage: "Creating your Reel" };
      videoUrl = polled.signedUrl;
      mediaType = "VIDEO";
    } else {
      const { data: videoJob, error: videoJobError } = await database
        .from("ai_video_jobs")
        .select(
          "id,status,safe_failure_code,output_asset_id,assets!ai_video_jobs_output_asset_id_fkey(storage_path)",
        )
        .eq("project_id", project.id)
        .eq("product_type", "REEL")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (videoJobError) throw videoJobError;
      if (!videoJob) {
        if (!version.final_asset_id)
          return {
            status: "GENERATING" as const,
            stage: "Preparing the Reel source",
          };
        await createAiVideoJob({
          workspaceId: proposal.workspace_id,
          brandId: proposal.brand_id,
          projectId: project.id,
          sourceAssetId: version.final_asset_id,
          userId: input.userId,
          promptText: [
            "Create a polished, natural vertical Instagram Reel from this branded image.",
            `Keep the focus on: ${version.headline || proposal.prompt}.`,
            "Preserve the brand and subject, avoid distorted text, and use gentle camera motion.",
          ].join(" "),
          qualityTier:
            adminVideoModel === "runway:BETTER" ? "BETTER" : "STANDARD",
          model: "WAN_3_0",
          productType: "REEL",
          idempotencyKey: `quick-create-reel:${input.proposalId}`,
        });
        return { status: "GENERATING" as const, stage: "Creating your Reel" };
      }
      if (["FAILED", "MODERATED"].includes(videoJob.status))
        return {
          status: "FAILED" as const,
          stage: "Reel generation stopped",
          message:
            videoJob.status === "MODERATED"
              ? "This image could not be animated safely. Try another image."
              : "BrandForge could not complete this Reel. Try another image or create an image post.",
        };
      if (videoJob.status !== "SUCCEEDED")
        return { status: "GENERATING" as const, stage: "Creating your Reel" };
      const videoAsset = Array.isArray(videoJob.assets)
        ? videoJob.assets[0]
        : videoJob.assets;
      if (!videoAsset?.storage_path)
        return { status: "GENERATING" as const, stage: "Finishing your Reel" };
      videoUrl = await new SupabaseAssetStorage().createSignedUrl({
        path: videoAsset.storage_path,
        expiresIn: 900,
      });
      mediaType = "VIDEO";
    }
  }
  const { data: post, error: postError } = await database
    .from("social_posts")
    .select("id,status,scheduled_for")
    .eq("project_id", project.id)
    .not("status", "eq", "CANCELLED")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (postError) throw postError;
  return {
    status: "READY" as const,
    stage: "Your post is ready",
    result: {
      projectId: project.id,
      creativeVersionId: version.id,
      versionNumber: version.version_number,
      imageUrl,
      mediaType,
      carouselSlideUrls,
      carouselSlides,
      videoUrl,
      headline: version.headline,
      supportingCopy: version.supporting_copy,
      callToAction: version.call_to_action,
      caption: version.caption,
      hashtags: version.hashtags ?? [],
      sourceImageAssetId: version.source_image_asset_id ?? undefined,
      postId: post?.id,
      postStatus: post?.status,
      scheduledFor: post?.scheduled_for,
    },
  };
}
