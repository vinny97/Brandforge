import { NextResponse } from "next/server";
import { z } from "zod";

import { requireUser } from "@/lib/auth/require-user";
import { requireWorkspaceAccess } from "@/lib/auth/workspace-access";
import {
  isCreativeEditorEnabled,
  isCreativeEditorSaveEnabled,
} from "@/lib/config/features";
import {
  CreativeEditorSaveError,
  saveCreativeEditorWorkingDocument,
} from "@/lib/creative-editor/save-service";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const requestSchema = z
  .object({
    projectId: z.string().uuid(),
    documentId: z.string().uuid(),
    expectedRevision: z.number().int().nonnegative(),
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
      { error: "EDITOR_SAVE_PAYLOAD_INVALID" },
      { status: 400 },
    );
  const user = await requireUser();
  const { data: project, error: projectError } =
    await createSupabaseAdminClient()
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
  try {
    return NextResponse.json(
      await saveCreativeEditorWorkingDocument({
        ...parsed.data,
        actorId: user.id,
      }),
    );
  } catch (error) {
    if (error instanceof CreativeEditorSaveError)
      return NextResponse.json(
        {
          error: error.code,
          message: error.message,
          ...(error.qa
            ? {
                issues: error.qa.issues.map((issue) => ({
                  code: issue.code,
                  message: issue.message,
                })),
              }
            : {}),
        },
        {
          status:
            error.code === "EDITOR_SAVE_CONFLICT"
              ? 409
              : error.code === "EDITOR_SAVE_IN_PROGRESS"
                ? 202
                : error.code === "EDITOR_SAVE_QA_FAILED"
                  ? 422
                  : 500,
        },
      );
    console.error("Creative editor immutable save failed", {
      projectId: parsed.data.projectId,
      documentId: parsed.data.documentId,
      error,
    });
    return NextResponse.json(
      {
        error: "EDITOR_SAVE_FAILED",
        message: "The final design could not be rendered.",
      },
      { status: 500 },
    );
  }
}
