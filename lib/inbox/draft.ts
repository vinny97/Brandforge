import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { completeStructuredJson } from "@/lib/ai/structured-completion";
import { isInboxEnabled } from "@/lib/config/features";

const draftSchema = z.object({
  reply: z.string().trim().min(1).max(1200),
});

type ThreadRow = {
  id: string;
  workspace_id: string;
  provider: string;
  kind: string;
  subject: string | null;
  participant_name: string | null;
};

type BrandRow = {
  id: string;
  name: string;
  industry: string | null;
  short_description: string | null;
  brand_voice: string | null;
  custom_brand_voice: string | null;
  target_audience: string | null;
  prohibited_words: string[] | null;
  default_call_to_action: string | null;
};

function formatMessage(input: {
  direction: string;
  authorName: string | null;
  body: string;
}) {
  const speaker =
    input.direction === "OUTBOUND"
      ? "Business"
      : input.authorName?.trim() || "Customer";
  return `${speaker}: ${input.body}`;
}

/**
 * Produces a draft only. The draft is stored on the thread for a human to
 * edit and explicitly send; nothing is sent from here.
 */
export async function generateInboxReplyDraft(input: {
  database: SupabaseClient;
  workspaceId: string;
  threadId: string;
}): Promise<string> {
  const { database, workspaceId, threadId } = input;
  const { data: threadData, error: threadError } = await database
    .from("inbox_threads")
    .select("id,workspace_id,provider,kind,subject,participant_name")
    .eq("id", threadId)
    .eq("workspace_id", workspaceId)
    .maybeSingle();
  if (threadError) throw threadError;
  const thread = threadData as ThreadRow | null;
  if (!thread) throw new Error("This conversation could not be found.");
  if (thread.kind === "REVIEW")
    throw new Error("Review replies are not available yet.");

  const [{ data: messageRows, error: messagesError }, { data: brandRow }] =
    await Promise.all([
      database
        .from("inbox_messages")
        .select("direction,body,author_name,sent_at")
        .eq("thread_id", thread.id)
        .eq("workspace_id", workspaceId)
        .order("sent_at", { ascending: false })
        .limit(16),
      database
        .from("brands")
        .select(
          "id,name,industry,short_description,brand_voice,custom_brand_voice,target_audience,prohibited_words,default_call_to_action",
        )
        .eq("workspace_id", workspaceId)
        .in("onboarding_status", ["REVIEW_REQUIRED", "COMPLETE"])
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);
  if (messagesError) throw messagesError;
  const messages = [...(messageRows ?? [])].reverse();
  if (messages.length === 0)
    throw new Error("There is no message to draft a reply to.");
  const brand = brandRow as BrandRow | null;

  let offerings: Array<Record<string, unknown>> = [];
  if (brand?.id) {
    const { data: products } = await database
      .from("products_services")
      .select("name,description,price_text,url,type")
      .eq("brand_id", brand.id)
      .eq("is_active", true)
      .limit(8);
    offerings = (products ?? []) as Array<Record<string, unknown>>;
  }

  if (!isInboxEnabled()) throw new Error("Inbox is not enabled.");

  const isPublicComment = thread.kind === "COMMENT";
  const channel =
    `${thread.provider.toLowerCase()} ${isPublicComment ? "public comment" : "direct message"}`;
  const system = [
    "You draft replies to customer messages and comments for a local business.",
    "Write in the business's voice and follow all brand rules below.",
    "",
    "Rules:",
    "- Reply to the latest customer message, using earlier messages only for context.",
    "- Keep it concise: usually 1–3 short sentences, under 80 words.",
    "- Never invent or guess prices, availability, opening hours, addresses, policies, or medical/legal claims. Use only the supplied business context and conversation.",
    "- If the answer needs information you do not have, say a team member will confirm shortly.",
    "- Do not promise refunds, discounts, bookings, or compensation.",
    "- For complaints or negative feedback, acknowledge the experience, apologise without admitting fault, and invite the customer to continue with the team.",
    "- For public comments, do not ask for private details publicly; ask the customer to send a direct message instead.",
    "- Do not use hashtags or markdown. Avoid emojis unless they are clearly part of the brand voice.",
    "- Write as the business, never as an AI. Never mention being an AI or an assistant.",
    '- Return JSON in the form {"reply":"..."} with no extra text.',
  ].join("\n");

  const user = {
    channel,
    threadKind: thread.kind,
    subject: thread.subject,
    customerName: thread.participant_name,
    brand: brand
      ? {
          name: brand.name,
          industry: brand.industry,
          description: brand.short_description,
          voice: brand.brand_voice,
          customVoice: brand.custom_brand_voice,
          audience: brand.target_audience,
          defaultCallToAction: brand.default_call_to_action,
          prohibitedWords: brand.prohibited_words ?? [],
        }
      : null,
    offerings,
    conversation: messages.map((message) =>
      formatMessage({
        direction: String(message.direction),
        authorName:
          typeof message.author_name === "string"
            ? message.author_name
            : null,
        body: String(message.body),
      }),
    ),
  };

  const result = await completeStructuredJson({
    schema: draftSchema,
    schemaName: "inbox_reply_draft",
    system,
    user,
  });
  return result.data.reply.trim().slice(0, 1200);
}
