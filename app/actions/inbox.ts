"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/require-user";
import {
  getCurrentWorkspace,
  requireWorkspaceAccess,
} from "@/lib/auth/workspace-access";
import { isInboxEnabled } from "@/lib/config/features";
import { generateInboxReplyDraft } from "@/lib/inbox/draft";
import { sendInboxReply } from "@/lib/inbox/reply";
import { syncInboxForWorkspace } from "@/lib/inbox/sync";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

function text(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function safeTab(value: string) {
  return ["messages", "comments", "reviews"].includes(value)
    ? value
    : "messages";
}

function inboxPath(input: {
  tab?: string;
  threadId?: string;
  extra?: Record<string, string | number | undefined | null>;
}) {
  const params = new URLSearchParams();
  params.set("tab", safeTab(input.tab ?? "messages"));
  if (input.threadId) params.set("thread", input.threadId);
  for (const [key, value] of Object.entries(input.extra ?? {})) {
    if (value !== undefined && value !== null && value !== "")
      params.set(key, String(value));
  }
  return `/app/inbox?${params.toString()}`;
}

function failureMessage(error: unknown, fallback: string) {
  const message = error instanceof Error ? error.message : fallback;
  return message.slice(0, 300) || fallback;
}

async function editableThread(threadId: string) {
  const user = await requireUser();
  const admin = createSupabaseAdminClient();
  const { data: thread, error } = await admin
    .from("inbox_threads")
    .select("id,workspace_id,kind")
    .eq("id", threadId)
    .maybeSingle();
  if (error || !thread) throw new Error("This conversation could not be found.");
  await requireWorkspaceAccess(user.id, thread.workspace_id, [
    "OWNER",
    "ADMIN",
    "EDITOR",
  ]);
  return {
    user,
    admin,
    thread: thread as { id: string; workspace_id: string; kind: string },
  };
}

export async function syncInboxAction(formData: FormData) {
  const tab = safeTab(text(formData, "tab"));
  const user = await requireUser();
  const membership = await getCurrentWorkspace(user.id);
  if (!membership) redirect("/app/onboarding");
  if (!isInboxEnabled())
    redirect(inboxPath({ tab, extra: { error: "Inbox is not enabled." } }));
  await requireWorkspaceAccess(user.id, membership.workspace_id);

  try {
    const result = await syncInboxForWorkspace(
      createSupabaseAdminClient(),
      membership.workspace_id,
    );
    revalidatePath("/app/inbox");
    redirect(
      inboxPath({
        tab,
        extra: {
          checked: result.connections,
          skipped: result.skipped,
          added: result.messagesAdded,
          newThreads: result.newThreads,
          error: result.errors[0],
        },
      }),
    );
  } catch (error) {
    const digest = (error as { digest?: string } | null)?.digest;
    if (typeof digest === "string" && digest.startsWith("NEXT_REDIRECT"))
      throw error;
    redirect(
      inboxPath({
        tab,
        extra: {
          error: failureMessage(error, "Could not check the inbox."),
        },
      }),
    );
  }
}

export async function sendInboxReplyAction(formData: FormData) {
  const tab = safeTab(text(formData, "tab"));
  const threadId = text(formData, "threadId");
  const body = text(formData, "body");
  if (!threadId)
    redirect(inboxPath({ tab, extra: { error: "Choose a conversation first." } }));

  try {
    const { user, admin, thread } = await editableThread(threadId);
    await sendInboxReply({
      database: admin,
      workspaceId: thread.workspace_id,
      threadId: thread.id,
      userId: user.id,
      body,
    });
    revalidatePath("/app/inbox");
    redirect(inboxPath({ tab, threadId, extra: { sent: 1 } }));
  } catch (error) {
    const digest = (error as { digest?: string } | null)?.digest;
    if (typeof digest === "string" && digest.startsWith("NEXT_REDIRECT"))
      throw error;
    redirect(
      inboxPath({
        tab,
        threadId,
        extra: {
          error: failureMessage(error, "Could not send this reply."),
        },
      }),
    );
  }
}

export async function markInboxThreadAction(formData: FormData) {
  const tab = safeTab(text(formData, "tab"));
  const threadId = text(formData, "threadId");
  const action = text(formData, "action");
  if (!threadId)
    redirect(inboxPath({ tab, extra: { error: "Choose a conversation first." } }));

  try {
    const user = await requireUser();
    const admin = createSupabaseAdminClient();
    const { data: thread, error } = await admin
      .from("inbox_threads")
      .select("id,workspace_id")
      .eq("id", threadId)
      .maybeSingle();
    if (error || !thread)
      throw new Error("This conversation could not be found.");
    if (action === "read") {
      await requireWorkspaceAccess(user.id, thread.workspace_id);
    } else {
      await requireWorkspaceAccess(user.id, thread.workspace_id, [
        "OWNER",
        "ADMIN",
        "EDITOR",
      ]);
    }
    const patch =
      action === "resolve"
        ? { status: "RESOLVED", unread_count: 0 }
        : action === "reopen"
          ? { status: "OPEN" }
          : { unread_count: 0 };
    const { error: updateError } = await admin
      .from("inbox_threads")
      .update(patch)
      .eq("id", threadId)
      .eq("workspace_id", thread.workspace_id);
    if (updateError) throw updateError;
    revalidatePath("/app/inbox");
    redirect(inboxPath({ tab, threadId }));
  } catch (error) {
    const digest = (error as { digest?: string } | null)?.digest;
    if (typeof digest === "string" && digest.startsWith("NEXT_REDIRECT"))
      throw error;
    redirect(
      inboxPath({
        tab,
        threadId,
        extra: {
          error: failureMessage(error, "Could not update this conversation."),
        },
      }),
    );
  }
}

export async function draftInboxReplyAction(formData: FormData) {
  const tab = safeTab(text(formData, "tab"));
  const threadId = text(formData, "threadId");
  if (!threadId)
    redirect(inboxPath({ tab, extra: { error: "Choose a conversation first." } }));

  try {
    const { admin, thread } = await editableThread(threadId);
    const draft = await generateInboxReplyDraft({
      database: admin,
      workspaceId: thread.workspace_id,
      threadId: thread.id,
    });
    const { error } = await admin
      .from("inbox_threads")
      .update({ ai_draft: draft.slice(0, 2000) })
      .eq("id", thread.id)
      .eq("workspace_id", thread.workspace_id);
    if (error) throw error;
    revalidatePath("/app/inbox");
    redirect(inboxPath({ tab, threadId, extra: { drafted: 1 } }));
  } catch (error) {
    const digest = (error as { digest?: string } | null)?.digest;
    if (typeof digest === "string" && digest.startsWith("NEXT_REDIRECT"))
      throw error;
    console.error("Inbox draft failed", error);
    redirect(
      inboxPath({
        tab,
        threadId,
        extra: {
          error: "Could not draft a reply right now. Please try again.",
        },
      }),
    );
  }
}
