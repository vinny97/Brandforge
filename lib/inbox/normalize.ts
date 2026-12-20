/**
 * Pure normalizers for provider payloads. Kept free of server-only imports so
 * they can be unit tested without network, database or Composio clients.
 */

export type InboxProvider = "INSTAGRAM" | "FACEBOOK";
export type InboxKind = "MESSAGE" | "COMMENT" | "REVIEW";
export type InboxDirection = "INBOUND" | "OUTBOUND";
export type InboxSentiment =
  | "POSITIVE"
  | "NEUTRAL"
  | "NEGATIVE"
  | "QUESTION"
  | "UNKNOWN";

export type NormalizedInboxMessage = {
  externalMessageId: string;
  direction: InboxDirection;
  body: string;
  authorExternalId: string | null;
  authorName: string | null;
  permalink: string | null;
  parentExternalId: string | null;
  sentAt: string;
  metadata: Record<string, unknown>;
};

export type NormalizedInboxThread = {
  provider: InboxProvider;
  kind: Exclude<InboxKind, "REVIEW">;
  dedupeKey: string;
  externalThreadId: string;
  subject: string | null;
  participantExternalId: string | null;
  participantName: string | null;
  participantAvatarUrl: string | null;
  externalPostUrl: string | null;
  messages: NormalizedInboxMessage[];
};

type JsonRecord = Record<string, unknown>;

function asRecord(value: unknown): JsonRecord | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as JsonRecord)
    : null;
}

function asArray(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  const record = asRecord(value);
  if (record && Array.isArray(record.data)) return record.data;
  return [];
}

function firstString(...values: unknown[]): string | null {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) return value.trim();
    if (typeof value === "number" && Number.isFinite(value))
      return String(value);
  }
  return null;
}

function safeIso(...values: unknown[]): string {
  for (const value of values) {
    if (typeof value !== "string" && typeof value !== "number") continue;
    const date = new Date(value);
    if (!Number.isNaN(date.getTime())) return date.toISOString();
  }
  return new Date(0).toISOString();
}

function truncate(value: string | null, length = 90) {
  if (!value) return null;
  const compact = value.replace(/\s+/g, " ").trim();
  if (!compact) return null;
  return compact.length > length
    ? `${compact.slice(0, length - 1).trimEnd()}…`
    : compact;
}

function unwrapToolData(value: unknown): unknown {
  let current = value;
  for (let depth = 0; depth < 6; depth += 1) {
    const record = asRecord(current);
    if (!record) return current;
    if (record.response_data !== undefined) {
      current = record.response_data;
      continue;
    }
    if (record.data !== undefined) {
      current = record.data;
      continue;
    }
    if (record.result !== undefined && asRecord(record.result)) {
      current = record.result;
      continue;
    }
    return record;
  }
  return current;
}

/**
 * Returns the list of records inside a Composio tool result, unwrapping the
 * SDK/API data wrappers and common Graph edge containers.
 */
export function extractComposioList(value: unknown): JsonRecord[] {
  const payload = unwrapToolData(value);
  if (Array.isArray(payload)) {
    return payload
      .map(asRecord)
      .filter((item): item is JsonRecord => Boolean(item));
  }
  const record = asRecord(payload);
  if (!record) return [];
  for (const key of [
    "data",
    "items",
    "pages",
    "comments",
    "messages",
    "posts",
    "result",
  ]) {
    const direct = record[key];
    if (Array.isArray(direct)) {
      return direct
        .map(asRecord)
        .filter((item): item is JsonRecord => Boolean(item));
    }
    const nested = asRecord(direct);
    if (nested && Array.isArray(nested.data)) {
      return nested.data
        .map(asRecord)
        .filter((item): item is JsonRecord => Boolean(item));
    }
  }
  return [];
}

/** Returns list or nested message rows from provider payloads. */
function toolData(value: unknown): unknown[] {
  return extractComposioList(value);
}

export function inboxThreadDedupeKey(
  provider: InboxProvider,
  kind: Exclude<InboxKind, "REVIEW">,
  externalThreadId: string,
) {
  return `${provider.toLowerCase()}:${kind.toLowerCase()}:${externalThreadId}`;
}

export function classifyInboxSentiment(body: string): InboxSentiment {
  const text = body.trim().toLowerCase();
  if (!text) return "UNKNOWN";
  const negative =
    /\b(refund|complaint|terrible|awful|worst|rude|disappointed|broken|scam|overcharged|never again|unacceptable|horrible|dirty|late|waiting too long)\b/.test(
      text,
    );
  if (negative) return "NEGATIVE";
  if (
    text.endsWith("?") ||
    /^(do|does|can|could|is|are|was|were|when|where|what|how|why|who|would|will|have|has|any)\b/.test(
      text,
    )
  ) {
    return "QUESTION";
  }
  const positive =
    /\b(love|lovely|great|amazing|best|thank you|thanks|delicious|fantastic|excellent|wonderful|recommend|perfect|beautiful)\b/.test(
      text,
    );
  if (positive) return "POSITIVE";
  return "NEUTRAL";
}

export function inboxSentimentNeedsAttention(sentiment: InboxSentiment) {
  return sentiment === "QUESTION" || sentiment === "NEGATIVE";
}

function latestInbound(messages: NormalizedInboxMessage[]) {
  return messages
    .filter((message) => message.direction === "INBOUND")
    .sort((a, b) => Date.parse(a.sentAt) - Date.parse(b.sentAt))
    .at(-1);
}

function collectCommentTree(
  value: unknown,
  depth = 0,
): Array<{ record: JsonRecord; depth: number }> {
  const record = asRecord(value);
  if (!record || depth > 2) return [];
  const children = asArray(asRecord(record.replies)?.data).concat(
    asArray(asRecord(record.comments)?.data),
  );
  return [
    { record, depth },
    ...children.flatMap((child) => collectCommentTree(child, depth + 1)),
  ];
}

export function normalizeInstagramComments(input: {
  media: JsonRecord;
  commentsResult: unknown;
  accountExternalId: string;
}): NormalizedInboxThread | null {
  const mediaId = firstString(input.media.id);
  if (!mediaId) return null;
  const seen = new Set<string>();
  const messages: NormalizedInboxMessage[] = [];
  for (const raw of toolData(input.commentsResult)) {
    for (const { record: comment } of collectCommentTree(raw)) {
      const id = firstString(comment.id);
      const body = firstString(comment.text, comment.message);
      if (!id || !body || seen.has(id)) continue;
      seen.add(id);
      const from = asRecord(comment.from_user) ?? asRecord(comment.from);
      const authorExternalId = firstString(from?.id);
      const authorName = firstString(
        comment.username,
        from?.username,
        from?.name,
      );
      const direction: InboxDirection =
        authorExternalId && authorExternalId === input.accountExternalId
          ? "OUTBOUND"
          : "INBOUND";
      messages.push({
        externalMessageId: id,
        direction,
        body,
        authorExternalId,
        authorName,
        permalink:
          firstString(comment.permalink) ??
          firstString(input.media.permalink),
        parentExternalId: firstString(
          comment.parent_id,
          asRecord(comment.parent)?.id,
        ),
        sentAt: safeIso(comment.timestamp, comment.created_time),
        metadata: {
          likeCount: comment.like_count ?? null,
          hidden: comment.hidden ?? null,
        },
      });
    }
  }
  messages.sort((a, b) => Date.parse(a.sentAt) - Date.parse(b.sentAt));
  const inbound = latestInbound(messages);
  if (!inbound) return null;
  return {
    provider: "INSTAGRAM",
    kind: "COMMENT",
    dedupeKey: inboxThreadDedupeKey("INSTAGRAM", "COMMENT", mediaId),
    externalThreadId: mediaId,
    subject:
      truncate(firstString(input.media.caption)) ?? "Instagram post comments",
    participantExternalId: inbound.authorExternalId,
    participantName: inbound.authorName ?? "Instagram user",
    participantAvatarUrl: null,
    externalPostUrl: firstString(input.media.permalink),
    messages,
  };
}

export function normalizeInstagramConversation(input: {
  conversation: JsonRecord;
  messagesResult: unknown;
  accountExternalId: string;
}): NormalizedInboxThread | null {
  const conversationId = firstString(input.conversation.id);
  if (!conversationId) return null;
  const rawMessages = toolData(input.messagesResult);
  const conversationMessages =
    rawMessages.length > 0
      ? rawMessages
      : asArray(asRecord(input.conversation.messages)?.data);
  const seen = new Set<string>();
  const messages: NormalizedInboxMessage[] = [];
  for (const raw of conversationMessages) {
    const message = asRecord(raw);
    if (!message) continue;
    const id = firstString(message.id);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const from = asRecord(message.from);
    const attachments = asArray(message.attachments);
    const body =
      firstString(message.message, message.text) ??
      (attachments.length > 0 ? "[Attachment]" : null);
    if (!body) continue;
    const authorExternalId = firstString(from?.id);
    const authorName = firstString(from?.username, from?.name);
    const direction: InboxDirection =
      authorExternalId && authorExternalId === input.accountExternalId
        ? "OUTBOUND"
        : "INBOUND";
    messages.push({
      externalMessageId: id,
      direction,
      body,
      authorExternalId,
      authorName,
      permalink: null,
      parentExternalId: null,
      sentAt: safeIso(message.created_time, message.timestamp),
      metadata: attachments.length > 0 ? { attachments } : {},
    });
  }
  messages.sort((a, b) => Date.parse(a.sentAt) - Date.parse(b.sentAt));
  const inbound = latestInbound(messages);
  if (!inbound) return null;
  return {
    provider: "INSTAGRAM",
    kind: "MESSAGE",
    dedupeKey: inboxThreadDedupeKey("INSTAGRAM", "MESSAGE", conversationId),
    externalThreadId: conversationId,
    subject: null,
    participantExternalId: inbound.authorExternalId,
    participantName: inbound.authorName ?? "Instagram user",
    participantAvatarUrl: null,
    externalPostUrl: null,
    messages,
  };
}

export function normalizeFacebookComments(input: {
  post: JsonRecord;
  commentsResult: unknown;
  pageId: string;
}): NormalizedInboxThread | null {
  const postId = firstString(input.post.id);
  if (!postId) return null;
  const seen = new Set<string>();
  const messages: NormalizedInboxMessage[] = [];
  for (const raw of toolData(input.commentsResult)) {
    for (const { record: comment } of collectCommentTree(raw)) {
      const id = firstString(comment.id);
      const body = firstString(comment.message);
      if (!id || !body || seen.has(id)) continue;
      seen.add(id);
      const from = asRecord(comment.from);
      const authorExternalId = firstString(from?.id);
      const direction: InboxDirection =
        authorExternalId === input.pageId ? "OUTBOUND" : "INBOUND";
      messages.push({
        externalMessageId: id,
        direction,
        body,
        authorExternalId,
        authorName: firstString(from?.name, comment.from_name),
        permalink:
          firstString(comment.permalink_url) ??
          firstString(input.post.permalink_url),
        parentExternalId: firstString(asRecord(comment.parent)?.id),
        sentAt: safeIso(comment.created_time),
        metadata: { likeCount: comment.like_count ?? null },
      });
    }
  }
  messages.sort((a, b) => Date.parse(a.sentAt) - Date.parse(b.sentAt));
  const inbound = latestInbound(messages);
  if (!inbound) return null;
  return {
    provider: "FACEBOOK",
    kind: "COMMENT",
    dedupeKey: inboxThreadDedupeKey("FACEBOOK", "COMMENT", postId),
    externalThreadId: postId,
    subject:
      truncate(firstString(input.post.message)) ?? "Facebook post comments",
    participantExternalId: inbound.authorExternalId,
    participantName: inbound.authorName ?? "Facebook user",
    participantAvatarUrl: null,
    externalPostUrl: firstString(input.post.permalink_url),
    messages,
  };
}

export function normalizeFacebookConversation(input: {
  conversation: JsonRecord;
  messagesResult?: unknown;
  pageId: string;
}): NormalizedInboxThread | null {
  const conversationId = firstString(input.conversation.id);
  if (!conversationId) return null;
  const fetched = toolData(input.messagesResult);
  const rawMessages =
    fetched.length > 0
      ? fetched
      : asArray(asRecord(input.conversation.messages)?.data);
  const seen = new Set<string>();
  const messages: NormalizedInboxMessage[] = [];
  for (const raw of rawMessages) {
    const message = asRecord(raw);
    if (!message) continue;
    const id = firstString(message.id);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const from = asRecord(message.from);
    const body = firstString(message.message, message.text);
    if (!body) continue;
    const authorExternalId = firstString(from?.id);
    const direction: InboxDirection =
      authorExternalId === input.pageId ? "OUTBOUND" : "INBOUND";
    messages.push({
      externalMessageId: id,
      direction,
      body,
      authorExternalId,
      authorName: firstString(from?.name),
      permalink: null,
      parentExternalId: null,
      sentAt: safeIso(message.created_time),
      metadata: {},
    });
  }
  messages.sort((a, b) => Date.parse(a.sentAt) - Date.parse(b.sentAt));
  const inbound = latestInbound(messages);
  if (!inbound) return null;
  return {
    provider: "FACEBOOK",
    kind: "MESSAGE",
    dedupeKey: inboxThreadDedupeKey("FACEBOOK", "MESSAGE", conversationId),
    externalThreadId: conversationId,
    subject: null,
    participantExternalId: inbound.authorExternalId,
    participantName: inbound.authorName ?? "Facebook user",
    participantAvatarUrl: null,
    externalPostUrl: null,
    messages,
  };
}

/** Extract a sent message/comment id from a Composio tool result. */
export function extractComposioResultId(
  result: unknown,
  depth = 0,
): string | null {
  if (depth > 6) return null;
  const record = asRecord(result);
  if (!record) return null;
  const direct = firstString(
    record.id,
    record.message_id,
    record.comment_id,
    record.external_id,
    record.post_id,
    record.messageId,
    record.commentId,
  );
  if (direct) return direct;
  for (const key of ["data", "response_data", "result", "response"]) {
    const nested = extractComposioResultId(record[key], depth + 1);
    if (nested) return nested;
  }
  return null;
}
