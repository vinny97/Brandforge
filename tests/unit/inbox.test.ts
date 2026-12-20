import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  classifyInboxSentiment,
  extractComposioList,
  extractComposioResultId,
  inboxSentimentNeedsAttention,
  normalizeFacebookComments,
  normalizeFacebookConversation,
  normalizeInstagramComments,
  normalizeInstagramConversation,
} from "@/lib/inbox/normalize";

describe("Inbox provider normalization", () => {
  it("normalizes Instagram comments and replies into one post thread", () => {
    const thread = normalizeInstagramComments({
      media: {
        id: "media_1",
        caption: "Fresh pastries every morning at the bakery counter",
        permalink: "https://instagram.com/p/abc",
      },
      accountExternalId: "ig_business",
      commentsResult: {
        data: [
          {
            id: "comment_1",
            text: "Do you have vegan options?",
            timestamp: "2026-12-20T08:00:00+0000",
            username: "customer.one",
            from_user: { id: "customer_1", username: "customer.one" },
            replies: {
              data: [
                {
                  id: "comment_2",
                  text: "Yes, the berry pastry is vegan.",
                  timestamp: "2026-12-20T08:05:00+0000",
                  username: "brand",
                  from_user: { id: "ig_business", username: "brand" },
                },
                {
                  id: "comment_3",
                  text: "Amazing, thank you!",
                  timestamp: "2026-12-20T08:10:00+0000",
                  username: "customer.one",
                  from_user: { id: "customer_1", username: "customer.one" },
                },
              ],
            },
          },
        ],
      },
    });

    expect(thread).not.toBeNull();
    expect(thread?.provider).toBe("INSTAGRAM");
    expect(thread?.kind).toBe("COMMENT");
    expect(thread?.dedupeKey).toBe("instagram:comment:media_1");
    expect(thread?.externalThreadId).toBe("media_1");
    expect(thread?.externalPostUrl).toBe("https://instagram.com/p/abc");
    expect(thread?.subject).toContain("Fresh pastries");
    expect(thread?.participantExternalId).toBe("customer_1");
    expect(thread?.messages.map((message) => message.externalMessageId)).toEqual([
      "comment_1",
      "comment_2",
      "comment_3",
    ]);
    expect(
      thread?.messages.map((message) => message.direction),
    ).toEqual(["INBOUND", "OUTBOUND", "INBOUND"]);
  });

  it("skips Instagram comment threads with no customer comments", () => {
    const thread = normalizeInstagramComments({
      media: { id: "media_1" },
      accountExternalId: "ig_business",
      commentsResult: {
        data: [
          {
            id: "comment_1",
            text: "Our own update",
            timestamp: "2026-12-20T08:05:00+0000",
            from_user: { id: "ig_business" },
          },
        ],
      },
    });
    expect(thread).toBeNull();
  });

  it("normalizes Instagram DM conversations using the participant's PSID", () => {
    const thread = normalizeInstagramConversation({
      conversation: { id: "conv_1" },
      accountExternalId: "ig_business",
      messagesResult: {
        data: [
          {
            id: "msg_1",
            message: "Can we book a table for four?",
            created_time: "2026-12-20T09:00:00+0000",
            from: { id: "igsid_customer", username: "diner" },
          },
          {
            id: "msg_2",
            message: "Of course — what time?",
            created_time: "2026-12-20T09:02:00+0000",
            from: { id: "ig_business", username: "brand" },
          },
        ],
      },
    });
    expect(thread?.kind).toBe("MESSAGE");
    expect(thread?.dedupeKey).toBe("instagram:message:conv_1");
    expect(thread?.participantExternalId).toBe("igsid_customer");
    expect(thread?.participantName).toBe("diner");
    expect(thread?.messages.map((message) => message.direction)).toEqual([
      "INBOUND",
      "OUTBOUND",
    ]);
  });

  it("normalizes Facebook comments and uses page id for outbound direction", () => {
    const thread = normalizeFacebookComments({
      post: {
        id: "page_post_1",
        message: "Sunday roast is back",
        permalink_url: "https://facebook.com/page/posts/1",
      },
      pageId: "page_1",
      commentsResult: {
        data: [
          {
            id: "fb_comment_1",
            message: "What time do you serve until?",
            created_time: "2026-12-20T10:00:00+0000",
            from: { id: "user_1", name: "Alex" },
            comments: {
              data: [
                {
                  id: "fb_comment_2",
                  message: "Until 6pm today.",
                  created_time: "2026-12-20T10:05:00+0000",
                  from: { id: "page_1", name: "The Pub" },
                },
              ],
            },
          },
        ],
      },
    });
    expect(thread?.dedupeKey).toBe("facebook:comment:page_post_1");
    expect(thread?.messages).toHaveLength(2);
    expect(thread?.messages[0]?.direction).toBe("INBOUND");
    expect(thread?.messages[1]?.direction).toBe("OUTBOUND");
    expect(thread?.participantExternalId).toBe("user_1");
    expect(thread?.subject).toBe("Sunday roast is back");
  });

  it("normalizes Facebook Messenger conversations", () => {
    const thread = normalizeFacebookConversation({
      pageId: "page_1",
      conversation: {
        id: "t_123",
        messages: {
          data: [
            {
              id: "m_1",
              message: "Are you open on Boxing Day?",
              created_time: "2026-12-20T11:00:00+0000",
              from: { id: "psid_1", name: "Sam" },
            },
            {
              id: "m_2",
              message: "We are closed on Boxing Day.",
              created_time: "2026-12-20T11:03:00+0000",
              from: { id: "page_1", name: "The Pub" },
            },
          ],
        },
      },
    });
    expect(thread?.kind).toBe("MESSAGE");
    expect(thread?.dedupeKey).toBe("facebook:message:t_123");
    expect(thread?.participantExternalId).toBe("psid_1");
    expect(thread?.participantName).toBe("Sam");
  });

  it("extracts sent ids from Composio tool responses", () => {
    expect(extractComposioResultId({ data: { id: "1789" } })).toBe("1789");
    expect(extractComposioResultId({ data: { message_id: "mid.1" } })).toBe(
      "mid.1",
    );
    expect(extractComposioResultId({ message_id: "mid.2" })).toBe("mid.2");
    expect(extractComposioResultId({ data: {} })).toBeNull();
  });

  it("unwraps Composio and Graph response wrappers", () => {
    expect(
      extractComposioList({
        data: {
          response_data: {
            data: [{ id: "post_1" }, { id: "post_2" }],
          },
        },
        successful: true,
      }),
    ).toEqual([{ id: "post_1" }, { id: "post_2" }]);
    expect(
      extractComposioList({
        data: {
          response_data: {
            messages: {
              data: [{ id: "m_1", message: "Hello" }],
            },
          },
        },
      }),
    ).toEqual([{ id: "m_1", message: "Hello" }]);
    expect(
      extractComposioList({
        data: { response_data: [{ id: "page_1", name: "The Pub" }] },
      }),
    ).toEqual([{ id: "page_1", name: "The Pub" }]);
    expect(
      extractComposioResultId({
        data: { response_data: { id: "comment_123" } },
      }),
    ).toBe("comment_123");
  });

  it("normalizes tool-wrapped Facebook comment and message payloads", () => {
    const commentThread = normalizeFacebookComments({
      post: { id: "post_1", message: "Hello" },
      pageId: "page_1",
      commentsResult: {
        data: {
          response_data: {
            data: [
              {
                id: "comment_1",
                message: "Is this available?",
                created_time: "2026-12-20T10:00:00+0000",
                from: { id: "user_1", name: "Alex" },
              },
            ],
          },
        },
      },
    });
    expect(commentThread?.messages).toHaveLength(1);
    expect(commentThread?.messages[0]?.body).toBe("Is this available?");

    const messageThread = normalizeFacebookConversation({
      pageId: "page_1",
      conversation: { id: "t_1" },
      messagesResult: {
        data: {
          response_data: {
            messages: {
              data: [
                {
                  id: "m_1",
                  message: "Hi there",
                  created_time: "2026-12-20T10:00:00+0000",
                  from: { id: "psid_1", name: "Sam" },
                },
              ],
            },
          },
        },
      },
    });
    expect(messageThread?.messages[0]?.body).toBe("Hi there");
    expect(messageThread?.participantExternalId).toBe("psid_1");
  });
});

describe("Inbox sentiment and attention", () => {
  it("classifies questions, negative feedback and positive comments", () => {
    expect(classifyInboxSentiment("Do you have vegan options?")).toBe(
      "QUESTION",
    );
    expect(classifyInboxSentiment("The order was cold and late.")).toBe(
      "NEGATIVE",
    );
    expect(classifyInboxSentiment("Lovely coffee, thank you!")).toBe(
      "POSITIVE",
    );
    expect(classifyInboxSentiment("See you Saturday.")).toBe("NEUTRAL");
    expect(inboxSentimentNeedsAttention("QUESTION")).toBe(true);
    expect(inboxSentimentNeedsAttention("NEGATIVE")).toBe(true);
    expect(inboxSentimentNeedsAttention("POSITIVE")).toBe(false);
  });
});

describe("Inbox safety rails", () => {
  it("stores inbox tables with tenant-scoped RLS and dedupe keys", () => {
    const migration = readFileSync(
      "supabase/migrations/202612200001_inbox_v1.sql",
      "utf8",
    );
    expect(migration).toContain("create table if not exists public.inbox_threads");
    expect(migration).toContain("create table if not exists public.inbox_messages");
    expect(migration).toContain("unique (workspace_id, dedupe_key)");
    expect(migration).toContain("unique (thread_id, external_message_id)");
    expect(migration).toContain("enable row level security");
    expect(migration).toContain("inbox_threads_select_member");
    expect(migration).toContain("inbox_messages_write_editor");
    expect(migration).toContain("Provider tokens remain in Composio");
  });

  it("never sends an AI draft automatically", () => {
    const draft = readFileSync("lib/inbox/draft.ts", "utf8");
    const reply = readFileSync("lib/inbox/reply.ts", "utf8");
    const page = readFileSync("app/app/inbox/page.tsx", "utf8");
    expect(draft).not.toContain("executeSocialTool");
    expect(draft).not.toContain("proxySocialGraph");
    expect(reply).toContain("only after an authenticated workspace editor");
    expect(page).toContain("Nothing sends until you");
    expect(page).toContain("Draft with AI");
  });

  it("protects the inbox cron route and keeps inbox opt-in", () => {
    const route = readFileSync("app/api/cron/inbox/route.ts", "utf8");
    expect(route).toContain("authorization");
    expect(route).toContain("Bearer ${secret}");
    expect(route).toContain("isInboxEnabled()");
    const features = readFileSync("lib/config/features.ts", "utf8");
    expect(features).toContain('FEATURE_INBOX_V1 === "true"');
  });
});
