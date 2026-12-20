import "server-only";

import {
  executeSocialTool,
  proxySocialGraph,
} from "@/lib/social/composio";
import {
  normalizeFacebookComments,
  normalizeFacebookConversation,
  normalizeInstagramComments,
  normalizeInstagramConversation,
  type NormalizedInboxThread,
} from "@/lib/inbox/normalize";

const GRAPH_BASE = "https://graph.facebook.com/v21.0";

export type InboxSyncConnection = {
  id: string;
  workspace_id: string;
  provider: "INSTAGRAM" | "FACEBOOK";
  account_external_id: string;
  account_name: string | null;
  composio_connected_account_id: string;
};

export type InboxProviderSyncResult = {
  threads: NormalizedInboxThread[];
  errors: string[];
};

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function extractedList(result: unknown): Record<string, unknown>[] {
  const root = asRecord(result);
  if (!root) return [];
  const topData = Array.isArray(root.data) ? root.data : null;
  const nestedData = asRecord(root.data);
  const list =
    topData ??
    (nestedData && Array.isArray(nestedData.data) ? nestedData.data : []);
  return list
    .map(asRecord)
    .filter((item): item is Record<string, unknown> => Boolean(item));
}

function errorMessage(error: unknown) {
  return error instanceof Error
    ? error.message.slice(0, 280)
    : String(error).slice(0, 280);
}

async function fetchInstagramComments(
  connection: InboxSyncConnection,
  errors: string[],
) {
  const threads: NormalizedInboxThread[] = [];
  const result = await executeSocialTool({
    provider: "instagram",
    workspaceId: connection.workspace_id,
    connectedAccountId: connection.composio_connected_account_id,
    tool: "INSTAGRAM_GET_USER_MEDIA",
    arguments: {
      ig_user_id: connection.account_external_id,
      limit: 10,
    },
  });
  const media = extractedList(result).slice(0, 10);
  for (const item of media) {
    const mediaId = typeof item.id === "string" ? item.id : null;
    if (!mediaId) continue;
    if (typeof item.comments_count === "number" && item.comments_count === 0)
      continue;
    try {
      const commentsResult = await executeSocialTool({
        provider: "instagram",
        workspaceId: connection.workspace_id,
        connectedAccountId: connection.composio_connected_account_id,
        tool: "INSTAGRAM_GET_POST_COMMENTS",
        arguments: { ig_post_id: mediaId, limit: 50 },
      });
      const thread = normalizeInstagramComments({
        media: item,
        commentsResult,
        accountExternalId: connection.account_external_id,
      });
      if (thread) threads.push(thread);
    } catch (error) {
      errors.push(
        `Instagram comments (${mediaId}): ${errorMessage(error)}`,
      );
    }
  }
  return threads;
}

async function fetchInstagramMessages(
  connection: InboxSyncConnection,
  errors: string[],
) {
  const threads: NormalizedInboxThread[] = [];
  const result = await executeSocialTool({
    provider: "instagram",
    workspaceId: connection.workspace_id,
    connectedAccountId: connection.composio_connected_account_id,
    tool: "INSTAGRAM_LIST_ALL_CONVERSATIONS",
    arguments: {
      ig_user_id: connection.account_external_id,
      limit: 15,
    },
  });
  const conversations = extractedList(result).slice(0, 15);
  for (const conversation of conversations) {
    const conversationId =
      typeof conversation.id === "string" ? conversation.id : null;
    if (!conversationId) continue;
    try {
      const messagesResult = await executeSocialTool({
        provider: "instagram",
        workspaceId: connection.workspace_id,
        connectedAccountId: connection.composio_connected_account_id,
        tool: "INSTAGRAM_LIST_ALL_MESSAGES",
        arguments: { conversation_id: conversationId, limit: 25 },
      });
      const thread = normalizeInstagramConversation({
        conversation,
        messagesResult,
        accountExternalId: connection.account_external_id,
      });
      if (thread) threads.push(thread);
    } catch (error) {
      errors.push(
        `Instagram messages (${conversationId}): ${errorMessage(error)}`,
      );
    }
  }
  return threads;
}

async function fetchFacebookComments(
  connection: InboxSyncConnection,
  errors: string[],
) {
  const threads: NormalizedInboxThread[] = [];
  const postsResult = await proxySocialGraph({
    provider: "facebook",
    connectedAccountId: connection.composio_connected_account_id,
    endpoint: `${GRAPH_BASE}/${encodeURIComponent(connection.account_external_id)}/posts`,
    method: "GET",
    parameters: [
      {
        in: "query",
        name: "fields",
        value: "id,permalink_url,created_time,message",
      },
      { in: "query", name: "limit", value: "10" },
    ],
  });
  const posts = extractedList(postsResult).slice(0, 10);
  for (const post of posts) {
    const postId = typeof post.id === "string" ? post.id : null;
    if (!postId) continue;
    try {
      const commentsResult = await proxySocialGraph({
        provider: "facebook",
        connectedAccountId: connection.composio_connected_account_id,
        endpoint: `${GRAPH_BASE}/${encodeURIComponent(postId)}/comments`,
        method: "GET",
        parameters: [
          {
            in: "query",
            name: "fields",
            value:
              "id,message,created_time,from,permalink_url,parent,comments.limit(20){id,message,created_time,from,permalink_url,parent}",
          },
          { in: "query", name: "limit", value: "50" },
        ],
      });
      const thread = normalizeFacebookComments({
        post,
        commentsResult,
        pageId: connection.account_external_id,
      });
      if (thread) threads.push(thread);
    } catch (error) {
      errors.push(`Facebook comments (${postId}): ${errorMessage(error)}`);
    }
  }
  return threads;
}

async function fetchFacebookMessages(
  connection: InboxSyncConnection,
  errors: string[],
) {
  const threads: NormalizedInboxThread[] = [];
  const result = await proxySocialGraph({
    provider: "facebook",
    connectedAccountId: connection.composio_connected_account_id,
    endpoint: `${GRAPH_BASE}/${encodeURIComponent(connection.account_external_id)}/conversations`,
    method: "GET",
    parameters: [
      {
        in: "query",
        name: "fields",
        value:
          "id,updated_time,participants,messages.limit(25){id,created_time,from,to,message}",
      },
      { in: "query", name: "limit", value: "15" },
    ],
  });
  const conversations = extractedList(result).slice(0, 15);
  for (const conversation of conversations) {
    try {
      const thread = normalizeFacebookConversation({
        conversation,
        pageId: connection.account_external_id,
      });
      if (thread) threads.push(thread);
    } catch (error) {
      const conversationId =
        typeof conversation.id === "string" ? conversation.id : "unknown";
      errors.push(
        `Facebook messages (${conversationId}): ${errorMessage(error)}`,
      );
    }
  }
  return threads;
}

/**
 * Fetches recent Inbox threads for one verified connection. Comments and DMs
 * are independent: a missing DM permission must not hide comments.
 */
export async function fetchInboxThreadsForConnection(
  connection: InboxSyncConnection,
): Promise<InboxProviderSyncResult> {
  const errors: string[] = [];
  const threads: NormalizedInboxThread[] = [];
  const jobs =
    connection.provider === "INSTAGRAM"
      ? [
          () => fetchInstagramComments(connection, errors),
          () => fetchInstagramMessages(connection, errors),
        ]
      : [
          () => fetchFacebookComments(connection, errors),
          () => fetchFacebookMessages(connection, errors),
        ];

  for (const job of jobs) {
    try {
      threads.push(...(await job()));
    } catch (error) {
      errors.push(errorMessage(error));
    }
  }

  const deduped = new Map<string, NormalizedInboxThread>();
  for (const thread of threads) deduped.set(thread.dedupeKey, thread);
  return { threads: [...deduped.values()], errors };
}
