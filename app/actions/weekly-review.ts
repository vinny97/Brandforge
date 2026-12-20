"use server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/require-user";
import { getCurrentWorkspace } from "@/lib/auth/workspace-access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function reviewSlot(input: {
  id: string;
  version: string;
  updated: string;
  shown: string;
  time: string;
  action: string;
  text: string;
}) {
  const user = await requireUser();
  const workspace = await getCurrentWorkspace(user.id);
  if (!workspace) return "Workspace unavailable.";
  const { error } = await createSupabaseAdminClient().rpc(
    "review_weekly_slot",
    {
      p_workspace: workspace.workspace_id,
      p_actor: user.id,
      p_slot: input.id,
      p_version: input.version,
      p_updated: input.updated,
      p_shown: input.shown,
      p_time: input.time,
      p_action: input.action,
      p_text: input.text,
    },
  );
  for (const path of [
    "/app",
    "/app/weekly-review",
    "/app/calendar",
    "/app/library",
  ])
    revalidatePath(path);
  return error?.message ?? null;
}
