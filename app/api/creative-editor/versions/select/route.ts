import { NextResponse } from "next/server";
import { z } from "zod";

import { requireUser } from "@/lib/auth/require-user";
import { requireWorkspaceAccess } from "@/lib/auth/workspace-access";
import {
  isCreativeEditorEnabled,
  isCreativeEditorSaveEnabled,
} from "@/lib/config/features";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const requestSchema = z
  .object({
    projectId: z.string().uuid(),
    versionId: z.string().uuid(),
    action: z.enum(["MAKE_CURRENT", "REPLACE_POST"]),
    postId: z.string().uuid().optional(),
    confirmApprovalInvalidation: z.boolean().default(false),
  })
  .strict();

export async function POST(request: Request) {
  if (!isCreativeEditorEnabled() || !isCreativeEditorSaveEnabled())
    return NextResponse.json(
      { error: "EDITOR_SAVE_DISABLED" },
      { status: 404 },
    );
  const parsed = requestSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success)
    return NextResponse.json(
      { error: "EDITOR_VERSION_ACTION_INVALID" },
      { status: 400 },
    );
  const user = await requireUser();
  const database = createSupabaseAdminClient();
  const { data: project, error: projectError } = await database
    .from("creative_projects")
    .select("id,workspace_id")
    .eq("id", parsed.data.projectId)
    .maybeSingle();
  if (projectError) throw projectError;
  if (!project)
    return NextResponse.json(
      { error: "EDITOR_NOT_AUTHORIZED" },
      { status: 404 },
    );
  await requireWorkspaceAccess(user.id, project.workspace_id, [
    "OWNER",
    "ADMIN",
    "EDITOR",
  ]);
  const { data, error } = await database.rpc("select_creative_editor_version", {
    p_project_id: parsed.data.projectId,
    p_version_id: parsed.data.versionId,
    p_action: parsed.data.action,
    p_post_id: parsed.data.postId ?? null,
    p_confirm_approval_invalidation: parsed.data.confirmApprovalInvalidation,
  });
  if (error) {
    const confirmationRequired = error.message?.includes(
      "creative_editor_confirmation_required",
    );
    return NextResponse.json(
      {
        error: confirmationRequired
          ? "EDITOR_APPROVAL_INVALIDATION_CONFIRMATION_REQUIRED"
          : "EDITOR_VERSION_ACTION_FAILED",
        message: confirmationRequired
          ? "Confirm that approval will be cleared while the schedule is preserved."
          : "This version could not be selected.",
      },
      { status: confirmationRequired ? 409 : 422 },
    );
  }
  const result = Array.isArray(data) ? data[0] : data;
  return NextResponse.json({
    projectId: result.project_id,
    versionId: result.version_id,
    postId: result.post_id,
    approvalInvalidated: result.approval_invalidated,
  });
}
