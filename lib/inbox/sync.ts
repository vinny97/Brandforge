import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import {
  classifyInboxSentiment,
  inboxSentimentNeedsAttention,
  type NormalizedInboxMessage,
  type NormalizedInboxThread,
} from "@/lib/inbox/normalize";
import {
  fetchInboxThreadsForConnection,
  type InboxSyncConnection,
} from "@/lib/inbox/providers";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

type ExistingThreadRow = {
  id: string;
  status: string;
  unread_count: number;
  last_message_at: string | null;
  last_inbound_at: string | null;
  ai_draft: string | null;
  subject: string | null;
  external_post_url: string | null;
  participant_external_id: string | null;
  participant_name: string | null;
  participant_avatar_url: string | null;
  metadata: Record<string, unknown> | null;
};

export type InboxSyncResult = {
  connectionId: string;
  provider: string;
  newThreads: number;
  threadsTouched: number;
  messagesAdded: number;
  errors: string[];
};

export type WorkspaceInboxSyncResult = {
  connections: number;
  skipped: number;
  newThreads: number;
  messagesAdded: number;
  errors: string[];
};

function timeValue(value: string | null | undefined) {
  if (!value) return 0;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function laterIso(a: string | null | undefined, b: string | null | undefined) {
  const aMs = timeValue(a);
  const bMs = timeValue(b);
  const chosen = Math.max(aMs, bMs);
  return chosen > 0 ? new Date(chosen).toISOString() : null;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function errorMessage(error: unknown) {
  return error instanceof Error
    ? error.message.slice(0, 400)
    : String(error).slice(0, 400);
}

async function persistThread(input: {
  database: SupabaseClient;
  workspaceId: string;
  connectionId: string;
  thread: NormalizedInboxThread;
  nowIso: string;
}) {
  const { database, workspaceId, connectionId, thread, nowIso } = input;
  const messages = [...thread.messages].sort(
    (a, b) => Date.parse(a.sentAt) - Date.parse(b.sentAt),
  );
  const latest = messages.at(-1);
  const latestInbound = messages
    .filter((message) => message.direction === "INBOUND")
    .at(-1);
  if (!latest || !latestInbound) return { created: false, messagesAdded: 0 };

  const sentiment = classifyInboxSentiment(latestInbound.body);
  const requiresAttention = inboxSentimentNeedsAttention(sentiment);

  const { data: existingData, error: existingError } = await database
    .from("inbox_threads")
    .select(
      "id,status,unread_count,last_message_at,last_inbound_at,ai_draft,subject,external_post_url,participant_external_id,participant_name,participant_avatar_url,metadata",
    )
    .eq("workspace_id", workspaceId)
    .eq("dedupe_key", thread.dedupeKey)
    .maybeSingle();
  if (existingError) throw existingError;
  const existing = existingData as ExistingThreadRow | null;

  let threadId = existing?.id;
  let created = false;
  if (!existing) {
    const { data: inserted, error: insertError } = await database
      .from("inbox_threads")
      .insert({
        workspace_id: workspaceId,
        connection_id: connectionId,
        provider: thread.provider,
        kind: thread.kind,
        dedupe_key: thread.dedupeKey,
        external_thread_id: thread.externalThreadId,
        subject: thread.subject,
        last_message_preview: latest.body.slice(0, 500),
        participant_external_id: thread.participantExternalId,
        participant_name: thread.participantName?.slice(0, 160) ?? null,
        participant_avatar_url: thread.participantAvatarUrl,
        status: "OPEN",
        unread_count: 0,
        sentiment,
        requires_attention: requiresAttention,
        last_message_at: latest.sentAt,
        last_inbound_at: latestInbound.sentAt,
        external_post_url: thread.externalPostUrl,
        metadata: {},
      })
      .select("id")
      .single();
    if (insertError || !inserted) throw insertError ?? new Error("Inbox thread insert failed.");
    threadId = inserted.id as string;
    created = true;
  }
  if (!threadId) throw new Error("Inbox thread id is missing.");

  const { data: existingMessageRows, error: messagesError } = await database
    .from("inbox_messages")
    .select("external_message_id,direction,body,sent_at")
    .eq("thread_id", threadId);
  if (messagesError) throw messagesError;

  const existingIds = new Set<string>();
  const outboundByBody = new Map<string, number[]>();
  for (const row of (existingMessageRows ?? []) as Array<{
    external_message_id: string;
    direction: string;
    body: string;
    sent_at: string;
  }>) {
    existingIds.add(row.external_message_id);
    if (row.direction === "OUTBOUND") {
      const list = outboundByBody.get(row.body) ?? [];
      list.push(timeValue(row.sent_at));
      outboundByBody.set(row.body, list);
    }
  }

  const toInsert: NormalizedInboxMessage[] = [];
  for (const message of messages) {
    if (existingIds.has(message.externalMessageId)) continue;
    if (message.direction === "OUTBOUND") {
      const recent = (outboundByBody.get(message.body) ?? []).some(
        (sentAt) => Math.abs(sentAt - timeValue(message.sentAt)) < 10 * 60_000,
      );
      if (recent) continue;
    }
    toInsert.push(message);
  }

  if (toInsert.length > 0) {
    const { error: insertMessagesError } = await database
      .from("inbox_messages")
      .upsert(
        toInsert.map((message) => ({
          thread_id: threadId,
          workspace_id: workspaceId,
          external_message_id: message.externalMessageId,
          direction: message.direction,
          body: message.body.slice(0, 4000),
          author_external_id: message.authorExternalId,
          author_name: message.authorName?.slice(0, 160) ?? null,
          permalink: message.permalink,
          parent_external_id: message.parentExternalId,
          sent_at: message.sentAt,
          metadata: message.metadata,
        })),
        { onConflict: "thread_id,external_message_id", ignoreDuplicates: true },
      );
    if (insertMessagesError) throw insertMessagesError;
  }

  const newInboundCount = toInsert.filter(
    (message) => message.direction === "INBOUND",
  ).length;

  if (created) {
    if (newInboundCount > 0) {
      const { error } = await database
        .from("inbox_threads")
        .update({
          unread_count: newInboundCount,
          metadata: { initializedAt: nowIso },
        })
        .eq("id", threadId);
      if (error) throw error;
    }
    return { created: true, messagesAdded: toInsert.length };
  }

  const existingInboundMs = timeValue(existing?.last_inbound_at);
  const latestInboundMs = timeValue(latestInbound.sentAt);
  const hasNewerInbound = !existing?.last_inbound_at || latestInboundMs > existingInboundMs;

  const patch: Record<string, unknown> = {
    connection_id: connectionId,
    last_message_at: laterIso(existing?.last_message_at, latest.sentAt),
    subject: thread.subject ?? existing?.subject ?? null,
    last_message_preview: latest.body.slice(0, 500),
    external_post_url:
      thread.externalPostUrl ?? existing?.external_post_url ?? null,
    metadata: { ...asRecord(existing?.metadata), lastCheckedAt: nowIso },
  };
  if (hasNewerInbound) {
    patch.participant_external_id =
      thread.participantExternalId ?? existing?.participant_external_id ?? null;
    patch.participant_name =
      thread.participantName?.slice(0, 160) ??
      existing?.participant_name ??
      null;
    patch.last_inbound_at = latestInbound.sentAt;
    patch.sentiment = sentiment;
    patch.requires_attention = requiresAttention;
  }
  if (newInboundCount > 0) {
    patch.unread_count = Math.min(
      999,
      Number(existing?.unread_count ?? 0) + newInboundCount,
    );
    patch.status = existing?.status === "RESOLVED" ? "OPEN" : existing?.status ?? "OPEN";
    patch.ai_draft = null;
  }

  const { error: updateError } = await database
    .from("inbox_threads")
    .update(patch)
    .eq("id", threadId);
  if (updateError) throw updateError;

  return { created: false, messagesAdded: toInsert.length };
}

/** Syncs one verified Instagram/Facebook connection into Inbox storage. */
export async function syncInboxConnection(
  database: SupabaseClient,
  connection: InboxSyncConnection,
): Promise<InboxSyncResult> {
  const nowIso = new Date().toISOString();
  const result: InboxSyncResult = {
    connectionId: connection.id,
    provider: connection.provider,
    newThreads: 0,
    threadsTouched: 0,
    messagesAdded: 0,
    errors: [],
  };

  try {
    const fetched = await fetchInboxThreadsForConnection(connection);
    result.errors.push(...fetched.errors);
    for (const thread of fetched.threads) {
      try {
        const persisted = await persistThread({
          database,
          workspaceId: connection.workspace_id,
          connectionId: connection.id,
          thread,
          nowIso,
        });
        if (persisted.created) result.newThreads += 1;
        result.threadsTouched += 1;
        result.messagesAdded += persisted.messagesAdded;
      } catch (error) {
        result.errors.push(`Inbox save (${thread.dedupeKey}): ${errorMessage(error)}`);
      }
    }
  } catch (error) {
    result.errors.push(errorMessage(error));
  }

  const syncError =
    result.errors.length > 0 ? result.errors.join(" | ").slice(0, 1000) : null;
  const { error: statusError } = await database
    .from("social_connections")
    .update({
      inbox_last_synced_at: nowIso,
      inbox_last_sync_error: syncError,
    })
    .eq("id", connection.id)
    .eq("workspace_id", connection.workspace_id);
  if (statusError) {
    result.errors.push(`Inbox status: ${errorMessage(statusError)}`);
  }
  return result;
}

function usableConnection(value: unknown): InboxSyncConnection | null {
  const row = asRecord(value);
  const id = typeof row.id === "string" ? row.id : null;
  const workspaceId =
    typeof row.workspace_id === "string" ? row.workspace_id : null;
  const provider =
    row.provider === "INSTAGRAM" || row.provider === "FACEBOOK"
      ? row.provider
      : null;
  const accountExternalId =
    typeof row.account_external_id === "string" ? row.account_external_id : null;
  const composioId =
    typeof row.composio_connected_account_id === "string"
      ? row.composio_connected_account_id
      : null;
  if (!id || !workspaceId || !provider || !accountExternalId || !composioId)
    return null;
  return {
    id,
    workspace_id: workspaceId,
    provider,
    account_external_id: accountExternalId,
    account_name:
      typeof row.account_name === "string" ? row.account_name : null,
    composio_connected_account_id: composioId,
  };
}

function partiallySynced(row: unknown, minIntervalMs: number, nowMs: number) {
  const record = asRecord(row);
  const lastSyncedAt = record.inbox_last_synced_at;
  if (typeof lastSyncedAt !== "string") return false;
  const last = Date.parse(lastSyncedAt);
  return Number.isFinite(last) && nowMs - last < minIntervalMs;
}

/** Manual/workspace sync used by the Inbox "Check now" action. */
export async function syncInboxForWorkspace(
  database: SupabaseClient,
  workspaceId: string,
  options?: { minIntervalMs?: number },
): Promise<WorkspaceInboxSyncResult> {
  const minIntervalMs = options?.minIntervalMs ?? 20_000;
  const nowMs = Date.now();
  const { data, error } = await database
    .from("social_connections")
    .select(
      "id,workspace_id,provider,account_external_id,account_name,composio_connected_account_id,inbox_last_synced_at",
    )
    .eq("workspace_id", workspaceId)
    .eq("status", "ACTIVE")
    .in("provider", ["INSTAGRAM", "FACEBOOK"])
    .order("updated_at", { ascending: false });
  if (error) throw error;

  const summary: WorkspaceInboxSyncResult = {
    connections: 0,
    skipped: 0,
    newThreads: 0,
    messagesAdded: 0,
    errors: [],
  };
  for (const row of data ?? []) {
    const connection = usableConnection(row);
    if (!connection) {
      summary.errors.push(
        "A connected account is missing its provider identifier and must be reconnected.",
      );
      continue;
    }
    if (partiallySynced(row, minIntervalMs, nowMs)) {
      summary.skipped += 1;
      continue;
    }
    const result = await syncInboxConnection(database, connection);
    summary.connections += 1;
    summary.newThreads += result.newThreads;
    summary.messagesAdded += result.messagesAdded;
    summary.errors.push(...result.errors);
  }
  return summary;
}

/** Cron sync across every active Instagram/Facebook connection. */
export async function syncAllInbox(
  database: SupabaseClient = createSupabaseAdminClient(),
): Promise<InboxSyncResult[]> {
  const { data, error } = await database
    .from("social_connections")
    .select(
      "id,workspace_id,provider,account_external_id,account_name,composio_connected_account_id",
    )
    .eq("status", "ACTIVE")
    .in("provider", ["INSTAGRAM", "FACEBOOK"])
    .order("updated_at", { ascending: false })
    .limit(200);
  if (error) throw error;

  const results: InboxSyncResult[] = [];
  for (const row of data ?? []) {
    const connection = usableConnection(row);
    if (!connection) continue;
    results.push(await syncInboxConnection(database, connection));
  }
  return results;
}
