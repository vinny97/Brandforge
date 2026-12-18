"use server";

import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/require-user";
import { requireWorkspaceAccess } from "@/lib/auth/workspace-access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  createAiVideoJob,
  type AiVideoProduct,
  type AiVideoQualityTier,
  type OpenRouterVideoModel,
} from "@/lib/ai-video/ai-video-service";

export async function requestAiVideo(
  projectId: string,
  model: OpenRouterVideoModel,
  qualityTier: AiVideoQualityTier,
  productType: AiVideoProduct,
) {
  const user = await requireUser();
  const admin = createSupabaseAdminClient();
  const { data: project, error: projectError } = await admin
    .from("creative_projects")
    .select("id,workspace_id,brand_id,title,offer")
    .eq("id", projectId)
    .single();
  if (projectError) throw projectError;
  await requireWorkspaceAccess(user.id, project.workspace_id, [
    "OWNER",
    "ADMIN",
    "EDITOR",
  ]);
  const { data: version, error: versionError } = await admin
    .from("creative_versions")
    .select("final_asset_id,headline,call_to_action")
    .eq("project_id", project.id)
    .order("version_number", { ascending: false })
    .limit(1)
    .single();
  if (versionError || !version.final_asset_id)
    throw new Error("Finish an image creative before requesting an AI video.");

  await createAiVideoJob({
    workspaceId: project.workspace_id,
    brandId: project.brand_id,
    projectId: project.id,
    sourceAssetId: version.final_asset_id,
    userId: user.id,
    promptText: [
      "Create a polished, natural vertical product video from this image.",
      `Keep the focus on: ${version.headline || project.offer || project.title}.`,
      "Preserve the product identity, avoid unreadable text, and use gentle camera motion.",
    ].join(" "),
    qualityTier,
    model,
    productType,
    idempotencyKey: `ai-video:${project.id}:${randomUUID()}`,
  });
  redirect(`/app/projects/${project.id}?video=queued`);
}
