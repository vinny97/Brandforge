"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/require-user";
import { getCurrentWorkspace } from "@/lib/auth/workspace-access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

function safeNotificationPath(value: string | null) {
  if (!value?.startsWith("/") || value.startsWith("//")) return "/app";
  const url = new URL(value, "https://brandforge.local");
  return url.origin === "https://brandforge.local"
    ? `${url.pathname}${url.search}${url.hash}`
    : "/app";
}

export async function openNotification(
  notificationId: string,
  actionUrl: string | null,
) {
  const user = await requireUser();
  const membership = await getCurrentWorkspace(user.id);
  if (!membership) redirect("/app");

  await createSupabaseAdminClient()
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("id", notificationId)
    .eq("workspace_id", membership.workspace_id)
    .or(`user_id.is.null,user_id.eq.${user.id}`);

  redirect(safeNotificationPath(actionUrl));
}

export async function markAllNotificationsRead() {
  const user = await requireUser();
  const membership = await getCurrentWorkspace(user.id);
  if (!membership) return;

  await createSupabaseAdminClient()
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("workspace_id", membership.workspace_id)
    .is("read_at", null)
    .or(`user_id.is.null,user_id.eq.${user.id}`);

  revalidatePath("/app", "layout");
}
