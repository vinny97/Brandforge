import "server-only";

import { randomUUID } from "node:crypto";

import { requireWorkspaceAccess } from "@/lib/auth/workspace-access";
import { enqueueCreativeGeneration } from "@/lib/creatives/generation-queue";
import { generatedCreativeBriefSchema } from "@/lib/domain/schemas";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { QuickCreateStructuredRevision } from "./revision-command";

function templateIdFromGenerationMetadata(metadata: unknown) {
  if (!metadata || typeof metadata !== "object") return undefined;
  const renderRecipe = (metadata as Record<string, unknown>).renderRecipe;
  if (!renderRecipe || typeof renderRecipe !== "object") return undefined;
  const template = (renderRecipe as Record<string, unknown>).template;
  if (!template || typeof template !== "object") return undefined;
  const id = (template as Record<string, unknown>).id;
  return typeof id === "string" ? id : undefined;
}

export function revisionGenerationPayload(
  revision: QuickCreateStructuredRevision,
  previous: {
    creativeBrief: unknown;
    generationMetadata: unknown;
    sourceImageAssetId?: string | null;
  },
) {
  const brief = generatedCreativeBriefSchema.parse(previous.creativeBrief);
  const templateId = templateIdFromGenerationMetadata(
    previous.generationMetadata,
  );
  if (revision.kind === "REWRITE_COPY")
    return {
      mode: "REGENERATE_COPY" as const,
      editInstructions: revision.instructions,
    };
  if (revision.kind === "CHANGE_IMAGE")
    return {
      mode: "EDIT" as const,
      editIntent: "DESIGN" as const,
      editedBrief: brief,
      requestedTemplateId: templateId,
      requestedSourceAssetId: revision.assetId,
    };
  if (revision.kind === "ANOTHER_DESIGN")
    return {
      mode: "EDIT" as const,
      editIntent: "DESIGN" as const,
      editedBrief: brief,
      requestedSourceAssetId: previous.sourceImageAssetId ?? undefined,
    };
  return {
    mode: "EDIT" as const,
    editIntent: "COPY" as const,
    editedBrief: {
      ...brief,
      callToAction: revision.callToAction,
    },
    requestedTemplateId: templateId,
    requestedSourceAssetId: previous.sourceImageAssetId ?? undefined,
  };
}

export async function queueQuickCreateRevision(input: {
  userId: string;
  proposalId: string;
  projectId: string;
  revision: QuickCreateStructuredRevision;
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
    throw new Error("This Quick Create result is no longer available.");
  await requireWorkspaceAccess(input.userId, proposal.workspace_id, [
    "OWNER",
    "ADMIN",
    "EDITOR",
  ]);

  const [
    { data: project, error: projectError },
    { data: previous, error: versionError },
  ] = await Promise.all([
    database
      .from("creative_projects")
      .select("id,status")
      .eq("id", input.projectId)
      .eq("workspace_id", proposal.workspace_id)
      .maybeSingle(),
    database
      .from("creative_versions")
      .select(
        "id,creative_brief,generation_metadata,source_image_asset_id,version_number",
      )
      .eq("project_id", input.projectId)
      .order("version_number", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  if (projectError) throw projectError;
  if (versionError) throw versionError;
  if (!project || !previous)
    throw new Error("BrandForge could not find the post to revise.");
  if (project.status !== "READY")
    throw new Error(
      "Wait for the current change to finish before trying another.",
    );

  const payload = revisionGenerationPayload(input.revision, {
    creativeBrief: previous.creative_brief,
    generationMetadata: previous.generation_metadata,
    sourceImageAssetId: previous.source_image_asset_id,
  });
  const queued = await enqueueCreativeGeneration({
    projectId: project.id,
    workspaceId: proposal.workspace_id,
    userId: input.userId,
    idempotencyKey: `quick-create:${input.proposalId}:revision:${randomUUID()}`,
    payload,
  });
  const event = await database.from("usage_events").insert({
    workspace_id: proposal.workspace_id,
    user_id: input.userId,
    project_id: project.id,
    event_type: "QUICK_CREATE_REVISION_REQUESTED",
    quantity: 1,
    metadata: {
      revision: input.revision.kind,
      previous_version_number: previous.version_number,
      preserves_source_image: input.revision.kind !== "CHANGE_IMAGE",
      preserves_copy:
        input.revision.kind === "CHANGE_IMAGE" ||
        input.revision.kind === "ANOTHER_DESIGN",
    },
  });
  if (event.error)
    console.error("Quick Create revision usage event could not be recorded", {
      projectId: project.id,
      message: event.error.message,
    });
  return { projectId: project.id, generationJobId: queued.jobId };
}
