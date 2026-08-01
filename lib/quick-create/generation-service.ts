import "server-only";

import { requireWorkspaceAccess } from "@/lib/auth/workspace-access";
import { enqueueCreativeGeneration } from "@/lib/creatives/generation-queue";
import { generatedCreativeBriefSchema } from "@/lib/domain/schemas";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { SupabaseAssetStorage } from "@/lib/storage/supabase";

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
      status: "DRAFT",
      campaign_id: context.campaignId ?? null,
      opportunity_id: context.opportunityId ?? null,
      created_by_user_id: input.userId,
    })
    .select("id")
    .single();
  if (projectError) throw projectError;

  let queued: Awaited<ReturnType<typeof enqueueCreativeGeneration>>;
  try {
    queued = await enqueueCreativeGeneration({
      projectId: project.id,
      workspaceId: proposal.workspace_id,
      userId: input.userId,
      idempotencyKey: `quick-create:${proposal.id}:initial`,
      payload: {
        mode: "INITIAL",
        editedBrief: brief,
        requestedTemplateId: proposal.template_id,
        requestedSourceAssetId: proposal.selected_asset_ids?.[0],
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
  if (context.opportunityId) {
    const { error: statusError } = await database
      .from("opportunities")
      .update({ status: "GENERATED", generated_project_id: project.id })
      .eq("id", context.opportunityId)
      .eq("brand_id", proposal.brand_id)
      .in("status", ["NEW", "VIEWED"]);
    if (statusError) throw statusError;
    const { error: opportunityEventError } = await database.from("usage_events").insert({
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
      format: "IMAGE",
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
    .select("workspace_id,project_id")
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
      .select("id,status")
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
  if (job.status === "FAILED" || project.status === "FAILED")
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
      "id,version_number,headline,supporting_copy,call_to_action,caption,hashtags,source_image_asset_id,final_asset_id,assets!creative_versions_final_asset_id_fkey(storage_path)",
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
