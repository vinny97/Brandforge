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
    const { data, error } = await createSupabaseAdminClient()
      .from("creative_projects")
      .select("id")
      .eq("id", parsed.data.projectId)
      .eq("workspace_id", parsed.data.workspaceId)
      .maybeSingle();
    if (error) throw error;
    if (!data)
      return NextResponse.json(
        { error: "EDITOR_NOT_AUTHORIZED" },
        { status: 404 },
      );
  }
  await recordCreativeEditorEvent(parsed.data);
  return NextResponse.json({ ok: true });
}
