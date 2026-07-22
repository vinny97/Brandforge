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
import { runCreativeGeneration } from "@/lib/creatives/generation-service";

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
  const idempotencyKey = String(formData.get("idempotencyKey") || randomUUID());
  const { data: existing } = await admin
    .from("generation_jobs")
    .select("project_id")
    .eq("idempotency_key", idempotencyKey)
    .maybeSingle();
  if (existing?.project_id) redirect(`/app/projects/${existing.project_id}`);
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
      created_by_user_id: user.id,
    })
    .select("id")
    .single();
  if (error) throw error;
  await runCreativeGeneration({
    projectId: project.id,
    userId: user.id,
    mode: "INITIAL",
    idempotencyKey,
  });
  redirect(`/app/projects/${project.id}`);
}

export async function saveCreativeEdit(projectId: string, formData: FormData) {
  const user = await requireUser();
  const admin = createSupabaseAdminClient();
  const { data: previous, error } = await admin
    .from("creative_versions")
    .select("creative_brief")
    .eq("project_id", projectId)
    .order("version_number", { ascending: false })
    .limit(1)
    .single();
  if (error) throw error;
  const brief = generatedCreativeBriefSchema.parse({
    ...previous.creative_brief,
    headline: formData.get("headline"),
    supportingCopy: formData.get("supportingCopy") || null,
    callToAction: formData.get("callToAction"),
    caption: formData.get("caption"),
    hashtags: String(formData.get("hashtags") ?? "")
      .split(/[\s,]+/)
      .filter(Boolean)
      .map((tag) => (tag.startsWith("#") ? tag : `#${tag}`)),
    templateFamily: formData.get("templateKey"),
  });
  await runCreativeGeneration({
    projectId,
    userId: user.id,
    mode: "EDIT",
    editedBrief: brief,
  });
  revalidatePath(`/app/projects/${projectId}`);
}

export async function regenerateCreative(
  projectId: string,
  mode: "REGENERATE_COPY" | "REGENERATE_VISUAL" | "REGENERATE_ALL",
) {
  const user = await requireUser();
  await runCreativeGeneration({ projectId, userId: user.id, mode });
  revalidatePath(`/app/projects/${projectId}`);
}

export async function restoreCreative(projectId: string, versionId: string) {
  const user = await requireUser();
  await runCreativeGeneration({
    projectId,
    userId: user.id,
    mode: "RESTORE",
    restoreVersionId: versionId,
  });
  revalidatePath(`/app/projects/${projectId}`);
}
