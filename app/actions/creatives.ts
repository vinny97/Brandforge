"use server";

import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/require-user";
import { requireWorkspaceAccess } from "@/lib/auth/workspace-access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  creativeInputSchema,
  generatedCreativeBriefSchema,
} from "@/lib/domain/schemas";
import {
  finalizeCredits,
  reserveCredits,
  reverseCredits,
} from "@/lib/billing/credits";
import { creditCost, creativeModeCreditAction } from "@/lib/billing/credit-costs";
import { isOpportunityEngineV1Enabled } from "@/lib/config/features";
import { outputDimensions, type OutputFormat } from "@/lib/domain/types";
import { getCreativeImageProvider } from "@/lib/brandforge/provider-registry";
import { generateAiSupportingVisual } from "@/lib/assets/ai-supporting-visual-service";
import { requireInternalTestWorkspaceAccess } from "@/lib/internal-testing/access";
import type { AiSupportingVisualRequest } from "@/lib/assets/ai-supporting-visual-policy";

type QueuedGenerationInput = {
  mode:
    | "INITIAL"
    | "EDIT"
    | "REGENERATE_COPY"
    | "REGENERATE_VISUAL"
    | "REGENERATE_ALL"
    | "RESTORE";
  editedBrief?: unknown;
  editIntent?: "COPY" | "DESIGN" | "COLOURS";
  requestedTemplateId?: string;
  requestedSourceAssetId?: string;
  restoreVersionId?: string;
};

async function enqueueCreativeGeneration(input: {
  projectId: string;
  workspaceId: string;
  userId: string;
  idempotencyKey: string;
  payload: QueuedGenerationInput;
}) {
  const admin = createSupabaseAdminClient();
  const action = creativeModeCreditAction(input.payload.mode);
  if (action)
    await reserveCredits({
      workspaceId: input.workspaceId,
      userId: input.userId,
      action,
      idempotencyKey: input.idempotencyKey,
      contentItemId: input.projectId,
      metadata: { mode: input.payload.mode },
    });
  const { error } = await admin.from("generation_jobs").insert({
    workspace_id: input.workspaceId,
    project_id: input.projectId,
    job_type: "CREATIVE_PLANNING",
    status: "QUEUED",
    idempotency_key: input.idempotencyKey,
    input_payload: {
      ...input.payload,
      userId: input.userId,
    },
    next_attempt_at: new Date().toISOString(),
  });
  if (error) {
    if (action)
      await reverseCredits(input.idempotencyKey, "Generation was not queued.");
    throw error;
  }
  if (!action) await finalizeCredits(input.idempotencyKey);
  await admin
    .from("creative_projects")
    .update({ status: "QUEUED" })
    .eq("id", input.projectId)
    .eq("workspace_id", input.workspaceId);
}

async function projectForGeneration(projectId: string, userId: string) {
  const { data, error } = await createSupabaseAdminClient()
    .from("creative_projects")
    .select("id, workspace_id")
    .eq("id", projectId)
    .single();
  if (error) throw error;
  await requireWorkspaceAccess(userId, data.workspace_id, [
    "OWNER",
    "ADMIN",
    "EDITOR",
  ]);
  return data;
}

export async function createCreative(formData: FormData) {
  const user = await requireUser();
  const parsed = creativeInputSchema.safeParse({
    brandId: formData.get("brandId"),
    objective: formData.get("objective"),
    offer: formData.get("offer"),
    audienceOverride: formData.get("audienceOverride") || undefined,
    outputFormat: formData.get("outputFormat"),
    additionalInstructions: formData.get("additionalInstructions") || undefined,
  });
  if (!parsed.success) throw new Error("Please complete the creative brief.");
  const admin = createSupabaseAdminClient();
  const internalTestSessionId = String(formData.get("internalTestSessionId") ?? "").trim();
  const opportunityId = isOpportunityEngineV1Enabled()
    ? String(formData.get("opportunityId") || "")
    : "";
  const { data: brand, error: brandError } = await admin
    .from("brands")
    .select("id, workspace_id, onboarding_status")
    .eq("id", parsed.data.brandId)
    .single();
  if (brandError) throw brandError;
  await requireWorkspaceAccess(user.id, brand.workspace_id, [
    "OWNER",
    "ADMIN",
    "EDITOR",
  ]);
  if (internalTestSessionId) {
    const testWorkspace = await admin
      .from("internal_test_sessions")
      .select("internal_test_workspace_id,workspace_id,brand_id,status")
      .eq("id", internalTestSessionId)
      .maybeSingle();
    if (
      !testWorkspace.data ||
      testWorkspace.data.workspace_id !== brand.workspace_id ||
      testWorkspace.data.brand_id !== brand.id ||
      testWorkspace.data.status !== "ACTIVE"
    ) throw new Error("INTERNAL_TEST_RECORD_NOT_FOUND");
    await requireInternalTestWorkspaceAccess(
      user.id,
      testWorkspace.data.internal_test_workspace_id,
      { write: true },
    );
  }
  const { data: opportunity, error: opportunityError } = opportunityId
    ? await admin
        .from("opportunities")
        .select("id,status,expires_at")
        .eq("id", opportunityId)
        .eq("brand_id", brand.id)
        .in("status", ["NEW", "VIEWED"])
        .gt("expires_at", new Date().toISOString())
        .maybeSingle()
    : { data: null, error: null };
  if (opportunityError) throw opportunityError;
  if (opportunityId && !opportunity)
    throw new Error("This opportunity is no longer available.");
  const idempotencyKey = String(formData.get("idempotencyKey") || randomUUID());
  const { data: existing } = await admin
    .from("generation_jobs")
    .select("project_id")
    .eq("idempotency_key", idempotencyKey)
    .maybeSingle();
  if (existing?.project_id) {
    if (opportunity) {
      const { error: statusError } = await admin
        .from("opportunities")
        .update({
          status: "GENERATED",
          generated_project_id: existing.project_id,
        })
        .eq("id", opportunity.id)
        .in("status", ["NEW", "VIEWED"]);
      if (statusError) throw statusError;
    }
    redirect(`/app/projects/${existing.project_id}`);
  }
  const { data: project, error } = await admin
    .from("creative_projects")
    .insert({
      workspace_id: brand.workspace_id,
      brand_id: brand.id,
      title: parsed.data.offer.slice(0, 80),
      objective: parsed.data.objective,
      offer: parsed.data.offer,
      audience_override: parsed.data.audienceOverride,
      additional_instructions: parsed.data.additionalInstructions,
      output_format: parsed.data.outputFormat,
      status: "QUEUED",
      opportunity_id: opportunity?.id ?? null,
      created_by_user_id: user.id,
    })
    .select("id")
    .single();
  if (error) throw error;
  if (internalTestSessionId) {
    const { data: latestAttempt } = await admin
      .from("internal_test_attempts")
      .select("attempt_number")
      .eq("internal_test_session_id", internalTestSessionId)
      .order("attempt_number", { ascending: false })
      .limit(1)
      .maybeSingle();
    const initialAction = creativeModeCreditAction("INITIAL");
    const { error: attemptError } = await admin.from("internal_test_attempts").insert({
      internal_test_session_id: internalTestSessionId,
      attempt_number: (latestAttempt?.attempt_number ?? 0) + 1,
      project_id: project.id,
      simulated_credit_estimate: initialAction ? creditCost(initialAction) : 0,
    });
    if (attemptError) throw attemptError;
  }
  try {
    await enqueueCreativeGeneration({
      projectId: project.id,
      workspaceId: brand.workspace_id,
      userId: user.id,
      idempotencyKey,
      payload: { mode: "INITIAL" },
    });
  } catch (queueError) {
    await admin
      .from("creative_projects")
      .delete()
      .eq("id", project.id)
      .eq("workspace_id", brand.workspace_id);
    throw queueError;
  }
  if (opportunity) {
    const { error: statusError } = await admin
      .from("opportunities")
      .update({ status: "GENERATED", generated_project_id: project.id })
      .eq("id", opportunity.id)
      .in("status", ["NEW", "VIEWED"]);
    if (statusError) throw statusError;
    const { error: eventError } = await admin.from("usage_events").insert({
      workspace_id: brand.workspace_id,
      user_id: user.id,
      event_type: "OPPORTUNITY_GENERATED",
      quantity: 1,
      metadata: {
        brand_id: brand.id,
        opportunity_id: opportunity.id,
        project_id: project.id,
      },
    });
    if (eventError) throw eventError;
  }
  redirect(`/app/projects/${project.id}`);
}

export async function saveCreativeEdit(projectId: string, formData: FormData) {
  const user = await requireUser();
  const admin = createSupabaseAdminClient();
  const project = await projectForGeneration(projectId, user.id);
  const { data: previous, error } = await admin
    .from("creative_versions")
    .select("creative_brief")
    .eq("project_id", projectId)
    .order("version_number", { ascending: false })
    .limit(1)
    .single();
  if (error) throw error;
  const previousBrief = generatedCreativeBriefSchema.parse(
    previous.creative_brief,
  );
  const editIntent =
    formData.get("editIntent") === "DESIGN" ? "DESIGN" : "COPY";
  const requestedTemplateId = String(formData.get("templateId") ?? "").trim();
  const requestedSourceAssetId = String(
    formData.get("sourceAssetId") ?? "",
  ).trim();
  const brief = generatedCreativeBriefSchema.parse({
    ...previousBrief,
    headline: formData.get("headline"),
    supportingCopy: formData.get("supportingCopy") || null,
    callToAction: formData.get("callToAction"),
    caption: formData.get("caption"),
    hashtags: String(formData.get("hashtags") ?? "")
      .split(/[\s,]+/)
      .filter(Boolean)
      .map((tag) => (tag.startsWith("#") ? tag : `#${tag}`)),
    templateFamily: previousBrief.templateFamily,
  });
  await enqueueCreativeGeneration({
    projectId,
    workspaceId: project.workspace_id,
    userId: user.id,
    idempotencyKey: `${projectId}:EDIT:${randomUUID()}`,
    payload: {
      mode: "EDIT",
      editedBrief: brief,
      editIntent,
      ...(editIntent === "DESIGN" && requestedTemplateId
        ? { requestedTemplateId }
        : {}),
      ...(editIntent === "DESIGN" && requestedSourceAssetId
        ? { requestedSourceAssetId }
        : {}),
    },
  });
  revalidatePath(`/app/projects/${projectId}`);
}

export async function rerenderCreativeColours(projectId: string) {
  const user = await requireUser();
  const admin = createSupabaseAdminClient();
  const project = await projectForGeneration(projectId, user.id);
  const { data: previous, error } = await admin
    .from("creative_versions")
    .select("creative_brief")
    .eq("project_id", projectId)
    .order("version_number", { ascending: false })
    .limit(1)
    .single();
  if (error) throw error;
  await enqueueCreativeGeneration({
    projectId,
    workspaceId: project.workspace_id,
    userId: user.id,
    idempotencyKey: `${projectId}:COLOURS:${randomUUID()}`,
    payload: {
      mode: "EDIT",
      editedBrief: generatedCreativeBriefSchema.parse(previous.creative_brief),
      editIntent: "COLOURS",
    },
  });
  revalidatePath(`/app/projects/${projectId}`);
}

export async function generateProjectSupportingVisual(
  projectId: string,
  formData: FormData,
) {
  const user = await requireUser();
  const admin = createSupabaseAdminClient();
  const project = await projectForGeneration(projectId, user.id);
  const { data: projectDetails, error } = await admin
    .from("creative_projects")
    .select("brand_id, output_format")
    .eq("id", projectId)
    .eq("workspace_id", project.workspace_id)
    .single();
  if (error) throw error;
  const dimensions =
    outputDimensions[projectDetails.output_format as OutputFormat];
  if (!dimensions)
    throw new Error(
      "This post format is not supported for a supporting visual.",
    );
  const idempotencyKey = `${projectId}:SUPPORTING_VISUAL:${randomUUID()}`;
  const imageProvider = getCreativeImageProvider();
  await generateAiSupportingVisual({
    workspaceId: project.workspace_id,
    brandId: projectDetails.brand_id,
    projectId,
    userId: user.id,
    idempotencyKey,
    category: String(
      formData.get("category") ?? "",
    ) as AiSupportingVisualRequest["category"],
    promptIntent: String(formData.get("promptIntent") ?? ""),
    userConfirmed: formData.get("userConfirmed") === "on",
    width: dimensions.width,
    height: dimensions.height,
    provider: {
      async generate(input) {
        const result = await imageProvider.generateImage({
          prompt: input.prompt,
          width: input.width,
          height: input.height,
          quality: "standard",
          idempotencyKey: input.idempotencyKey,
        });
        return {
          ...result.data,
          width: result.data.width ?? input.width,
          height: result.data.height ?? input.height,
          provider: result.provider,
          model: result.model,
        };
      },
    },
  });
  revalidatePath(`/app/projects/${projectId}`);
  redirect(`/app/projects/${projectId}?supportingVisual=queued`);
}

export async function regenerateCreative(
  projectId: string,
  mode: "REGENERATE_COPY" | "REGENERATE_VISUAL" | "REGENERATE_ALL",
) {
  const user = await requireUser();
  const project = await projectForGeneration(projectId, user.id);
  await enqueueCreativeGeneration({
    projectId,
    workspaceId: project.workspace_id,
    userId: user.id,
    idempotencyKey: `${projectId}:${mode}:${randomUUID()}`,
    payload: { mode },
  });
  revalidatePath(`/app/projects/${projectId}`);
}

export async function restoreCreative(projectId: string, versionId: string) {
  const user = await requireUser();
  const project = await projectForGeneration(projectId, user.id);
  await enqueueCreativeGeneration({
    projectId,
    workspaceId: project.workspace_id,
    userId: user.id,
    idempotencyKey: `${projectId}:RESTORE:${versionId}:${randomUUID()}`,
    payload: { mode: "RESTORE", restoreVersionId: versionId },
  });
  revalidatePath(`/app/projects/${projectId}`);
}
