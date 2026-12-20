import "server-only";

import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  executeSocialTool,
  proxySocialGraph,
} from "@/lib/social/composio";
import { extractComposioResultId } from "@/lib/inbox/normalize";

const GRAPH_BASE = "https://graph.facebook.com/v21.0";
const MAX_REPLY_LENGTH = 1000;

type ThreadRow = {
  id: string;
  workspace_id: string;
  connection_id: string | null;
  provider: string;
  kind: string;
  participant_external_id: string | null;
  metadata: Record<string, unknown> | null;
};

type ConnectionRow = {
  id: string;
  workspace_id: string;
  provider: string;
  status: string;
  account_external_id: string | null;
  account_name: string | null;
  composio_connected_account_id: string | null;
};

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function responseId(result: unknown) {
  const record = asRecord(result);
  const data = asRecord(record.data) ?? record;
  const direct = extractComposioResultId(result);
  if (direct) return direct;
  for (const key of ["message_id", "post_id", "comment_id"]) {
    if (typeof data[key] === "string" && data[key]) return data[key] as string;
  }
  return null;
}

function providerFailure(error: unknown) {
  const message =
    error instanceof Error ? error.message : String(error ?? "Unknown error");
  return new Error(`Could not send this reply: ${message.slice(0, 300)}`);
}

export type SendInboxReplyResult = {
  threadId: string;
  messageId: string;
};

/**
 * Sends a reply only after an authenticated workspace editor submits the
 * reply form. There is no automatic send path.
 */
export async function sendInboxReply(input: {
  database: SupabaseClient;
  workspaceId: string;
  threadId: string;
  userId: string;
  body: string;
}): Promise<SendInboxReplyResult> {
  const body = input.body.trim();
  if (!body) throw new Error("Write a reply before sending.");
  if (body.length > MAX_REPLY_LENGTH)
    throw new Error(`Replies must be ${MAX_REPLY_LENGTH} characters or fewer.`);

  const { database, workspaceId, threadId, userId } = input;
  const { data: threadData, error: threadError } = await database
    .from("inbox_threads")
    .select(
      "id,workspace_id,connection_id,provider,kind,participant_external_id,metadata",
    )
    .eq("id", threadId)
    .eq("workspace_id", workspaceId)
    .maybeSingle();
  if (threadError) throw threadError;
  const thread = threadData as ThreadRow | null;
  if (!thread) throw new Error("This conversation could not be found.");
  if (thread.kind === "REVIEW")
    throw new Error("Review replies are not available yet.");
  if (thread.kind !== "MESSAGE" && thread.kind !== "COMMENT")
    throw new Error("This conversation type cannot be replied to.");
  if (!thread.connection_id)
    throw new Error("Reconnect this channel before replying.");

  const { data: connectionData, error: connectionError } = await database
    .from("social_connections")
    .select(
      "id,workspace_id,provider,status,account_external_id,account_name,composio_connected_account_id",
    )
    .eq("id", thread.connection_id)
    .eq("workspace_id", workspaceId)
    .maybeSingle();
  if (connectionError) throw connectionError;
  const connection = connectionData as ConnectionRow | null;
  if (
    !connection ||
    connection.status !== "ACTIVE" ||
    !connection.composio_connected_account_id ||
    !connection.account_external_id ||
    !["INSTAGRAM", "FACEBOOK"].includes(connection.provider) ||
    connection.provider !== thread.provider
  ) {
    throw new Error(
      "Reconnect this channel in Integrations before sending a reply.",
    );
  }

  let externalMessageId: string | null = null;
  try {
    if (thread.kind === "MESSAGE") {
      const recipientId = thread.participant_external_id;
      if (!recipientId)
        throw new Error("This conversation is missing its recipient id.");
      if (connection.provider === "INSTAGRAM") {
        const result = await executeSocialTool({
          provider: "instagram",
          workspaceId,
          connectedAccountId: connection.composio_connected_account_id,
          tool: "INSTAGRAM_SEND_TEXT_MESSAGE",
          arguments: {
            recipient_id: recipientId,
            text: body,
            ig_user_id: connection.account_external_id,
          },
        });
        externalMessageId = responseId(result);
      } else {
        const result = await proxySocialGraph({
          provider: "facebook",
          connectedAccountId: connection.composio_connected_account_id,
          endpoint: `${GRAPH_BASE}/${encodeURIComponent(connection.account_external_id)}/messages`,
          method: "POST",
          body: {
            recipient: { id: recipientId },
            messaging_type: "RESPONSE",
            message: { text: body },
          },
        });
        externalMessageId = responseId(result);
      }
    } else {
      const { data: inbound, error: inboundError } = await database
        .from("inbox_messages")
        .select("external_message_id")
        .eq("thread_id", thread.id)
        .eq("workspace_id", workspaceId)
        .eq("direction", "INBOUND")
        .order("sent_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (inboundError) throw inboundError;
      const targetId =
        (inbound as { external_message_id?: string } | null)
          ?.external_message_id ?? null;
      if (!targetId)
        throw new Error("There is no customer comment to reply to.");
      if (connection.provider === "INSTAGRAM") {
        const result = await executeSocialTool({
          provider: "instagram",
          workspaceId,
          connectedAccountId: connection.composio_connected_account_id,
          tool: "INSTAGRAM_REPLY_TO_COMMENT",
          arguments: { ig_comment_id: targetId, message: body },
        });
        externalMessageId = responseId(result);
      } else {
        const result = await proxySocialGraph({
          provider: "facebook",
          connectedAccountId: connection.composio_connected_account_id,
          endpoint: `${GRAPH_BASE}/${encodeURIComponent(targetId)}/comments`,
          method: "POST",
          body: { message: body },
        });
        externalMessageId = responseId(result);
      }
    }
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message === "This conversation is missing its recipient id." ||
        error.message === "There is no customer comment to reply to.")
    ) {
      throw error;
    }
    throw providerFailure(error);
  }

  const resolvedExternalId = externalMessageId ?? `local:${randomUUID()}`;
  const nowIso = new Date().toISOString();
  const { error: messageError } = await database
    .from("inbox_messages")
    .upsert(
      {
        thread_id: thread.id,
        workspace_id: workspaceId,
        external_message_id: resolvedExternalId,
        direction: "OUTBOUND",
        body,
        author_external_id: connection.account_external_id,
        author_name: connection.account_name,
        sent_at: nowIso,
        metadata: {
          replySentByUserId: userId,
          provider: connection.provider,
          kind: thread.kind,
        },
      },
      { onConflict: "thread_id,external_message_id" },
    );
  if (messageError) throw messageError;

  const { error: threadUpdateError } = await database
    .from("inbox_threads")
    .update({
      last_message_at: nowIso,
      unread_count: 0,
      ai_draft: null,
      metadata: {
        ...asRecord(thread.metadata),
        lastRepliedAt: nowIso,
        lastRepliedBy: userId,
      },
    })
    .eq("id", thread.id)
    .eq("workspace_id", workspaceId);
  if (threadUpdateError) {
    // The provider accepted the reply. Do not surface a failure that could
    // cause the user to send the same reply twice.
    console.error("Inbox reply saved with provider but thread update failed", {
      threadId: thread.id,
      error: threadUpdateError.message,
    });
  }

  return { threadId: thread.id, messageId: resolvedExternalId };
}
