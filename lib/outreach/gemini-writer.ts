import "server-only";
import { z } from "zod";
import {
  generateOpenRouterStructuredJson,
  isOpenRouterTextConfigured,
} from "@/lib/ai/openrouter-text-client";
import { generateGeminiJson } from "@/lib/ai/gemini-client";
import { getServerEnvironment } from "@/lib/config/env";

export type GeminiOutreachDraft = {
  websiteSummary: string;
  services: string[];
  subject: string;
  bodyText: string;
  bodyHtml: string;
};

const outreachDraftSchema = z.object({
  websiteSummary: z.string(),
  services: z.array(z.string()).default([]),
  subject: z.string(),
  bodyText: z.string(),
});

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function plainTextToCleanHtml(text: string): string {
  const paragraphs = text
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
  return paragraphs
    .map(
      (p) =>
        `<p style="margin:0 0 14px 0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:15px;line-height:1.6;color:#222222;">${escapeHtml(p).replace(/\n/g, "<br/>")}</p>`,
    )
    .join("");
}

/**
 * Generates personalised UK B2B outreach copy using:
 * 1. OpenRouter free (`openrouter/free`)
 * 2. Direct Google AI Studio (`GEMINI_API_KEY`) fallback if OpenRouter free fails
 * Never uses paid OpenRouter Luna or OpenAI models.
 */
export async function generatePersonalizedOutreachEmail(input: {
  businessName: string;
  category: string | null;
  city: string | null;
  websiteUrl: string;
  rating: number | null;
  reviewCount: number | null;
  websiteText: string;
  senderName: string;
  offerAngle?: string | null;
}): Promise<GeminiOutreachDraft> {
  const offerAngle =
    input.offerAngle?.trim() ||
    "BrandForge scans your website and builds 2 free, ready-to-approve social media posts in your brand's voice (no credit card needed) at https://brand-forge.co.uk";

  const system = `You are writing a short, warm, human UK B2B outreach email on behalf of ${input.senderName} at BrandForge (https://brand-forge.co.uk).
Return valid JSON ONLY with keys: "websiteSummary", "services", "subject", "bodyText".`;

  const user = `Here is the real information about the local business:
- Business name: ${input.businessName}
- Category: ${input.category ?? "Local business"}
- Location: ${input.city ?? "UK"}
- Website: ${input.websiteUrl}
- Google rating: ${input.rating ? `${input.rating} stars (${input.reviewCount ?? 0} reviews)` : "Not listed"}
- Our offer: ${offerAngle}

Extracted text from their website:
"""
${input.websiteText.slice(0, 4_500) || "(Website text could not be fetched; rely only on the business name, category, and location above — do NOT invent services.)"}
"""

Tasks:
1. Write "websiteSummary": a factual 1-2 sentence summary of what this business does and what makes them stand out, strictly based on the text above.
2. Extract "services": up to 5 concrete services or products actually mentioned on their site (empty array if none found).
3. Write "subject": a short, natural subject line (4-8 words, lowercase/sentence case, no emojis, no clickbait, no ALL CAPS, mentions the business name or a real detail).
4. Write "bodyText": a concise 85-125 word plain-English UK email that:
   - Opens with a genuine, specific observation about their business from the website text (or their Google rating/city).
   - Briefly explains how BrandForge helps busy small businesses keep Instagram/TikTok consistent by planning a week of posts from their website so they just review and approve.
   - Invites them to try the free website preview (2 free posts, no card required) at https://brand-forge.co.uk.
   - Signs off cleanly as "${input.senderName}" and ends with a polite 1-line opt-out: "If this isn't relevant right now, just reply 'no thanks' and I won't email again."
   - Never sounds pushy, robotic, or overly salesy.`;

  const env = getServerEnvironment();
  let parsed: z.infer<typeof outreachDraftSchema> | null = null;
  let openRouterError: unknown = null;

  if (isOpenRouterTextConfigured(env)) {
    try {
      const freeResult = await generateOpenRouterStructuredJson({
        schema: outreachDraftSchema,
        schemaName: "outreach_email_draft",
        system,
        user,
        model: "openrouter/free",
      });
      parsed = freeResult.data;
    } catch (error) {
      openRouterError = error;
    }
  }

  if (!parsed) {
    const geminiApiKey =
      process.env.GEMINI_API_KEY?.trim() || env.GEMINI_API_KEY?.trim();
    if (!geminiApiKey) {
      if (openRouterError instanceof Error) throw openRouterError;
      throw new Error(
        "Neither OPENROUTER_API_KEY (openrouter/free) nor GEMINI_API_KEY is configured for outreach.",
      );
    }

    const raw = await generateGeminiJson({
      system,
      user,
      jsonSchema: z.toJSONSchema(outreachDraftSchema),
      apiKey: geminiApiKey,
      model:
        process.env.OUTREACH_GEMINI_MODEL?.trim() ||
        env.GEMINI_TEXT_MODEL ||
        "gemini-3.5-flash",
    });
    parsed = outreachDraftSchema.parse(raw);
  }

  const websiteSummary = parsed.websiteSummary.trim()
    ? parsed.websiteSummary.trim().slice(0, 500)
    : `${input.businessName} is a ${input.category ?? "local business"}${input.city ? ` in ${input.city}` : ""}.`;
  const services = parsed.services
    .filter((s) => s.trim().length > 0)
    .map((s) => s.trim().slice(0, 80))
    .slice(0, 5);
  const subject = parsed.subject.trim()
    ? parsed.subject.trim().slice(0, 140)
    : `Quick social media idea for ${input.businessName}`;
  const bodyText = parsed.bodyText.trim()
    ? parsed.bodyText.trim()
    : `Hi ${input.businessName} team,\n\nI came across your website and loved what you're building. I'm building BrandForge (https://brand-forge.co.uk) to help busy businesses turn their website into ready-to-approve social posts each week.\n\nYou can try a free preview of 2 posts built from your site — no card needed.\n\nBest,\n${input.senderName}\n\nIf this isn't relevant right now, just reply 'no thanks' and I won't email again.`;

  return {
    websiteSummary,
    services,
    subject,
    bodyText,
    bodyHtml: plainTextToCleanHtml(bodyText),
  };
}
