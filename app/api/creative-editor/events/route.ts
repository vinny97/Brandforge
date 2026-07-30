import { NextResponse } from "next/server";

import { requireUser } from "@/lib/auth/require-user";
import { requireWorkspaceAccess } from "@/lib/auth/workspace-access";
import {
  creativeEditorEventSchema,
  recordCreativeEditorEvent,
} from "@/lib/creative-editor/observability";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  const parsed = creativeEditorEventSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success)
    return NextResponse.json(
      { error: "EDITOR_EVENT_INVALID" },
      { status: 400 },
    );
  const user = await requireUser();
  await requireWorkspaceAccess(user.id, parsed.data.workspaceId, [
    "OWNER",
    "ADMIN",
    "EDITOR",
  ]);
  if (parsed.data.projectId) {
    const database = createSupabaseAdminClient();
    const { data: project, error } = await database
      .from("creative_projects")
      .select("id,brand_id")
      .eq("id", parsed.data.projectId)
      .eq("workspace_id", parsed.data.workspaceId)
      .maybeSingle();
    if (error) throw error;
    if (
      !project ||
      (parsed.data.brandId && project.brand_id !== parsed.data.brandId)
    )
      return NextResponse.json(
        { error: "EDITOR_NOT_AUTHORIZED" },
        { status: 404 },
      );
    const [documentResult, versionResult] = await Promise.all([
      parsed.data.documentId
        ? database
            .from("editable_creative_documents")
            .select("id")
            .eq("id", parsed.data.documentId)
            .eq("workspace_id", parsed.data.workspaceId)
            .eq("project_id", parsed.data.projectId)
            .maybeSingle()
        : Promise.resolve({ data: { id: "not-requested" }, error: null }),
      parsed.data.creativeVersionId
        ? database
            .from("creative_versions")
            .select("id")
            .eq("id", parsed.data.creativeVersionId)
            .eq("project_id", parsed.data.projectId)
            .maybeSingle()
        : Promise.resolve({ data: { id: "not-requested" }, error: null }),
    ]);
    if (documentResult.error) throw documentResult.error;
    if (versionResult.error) throw versionResult.error;
    if (!documentResult.data || !versionResult.data)
      return NextResponse.json(
        { error: "EDITOR_NOT_AUTHORIZED" },
        { status: 404 },
      );
  }
  await recordCreativeEditorEvent(parsed.data);
  return NextResponse.json({ ok: true });
}
