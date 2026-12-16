import "server-only";

export type GeminiOutreachDraft = {
  websiteSummary: string;
  services: string[];
  subject: string;
  bodyText: string;
  bodyHtml: string;
};

function getGeminiApiKey(): string | null {
  return (
    process.env.GEMINI_API_KEY?.trim() ||
    process.env.GOOGLE_API_KEY?.trim() ||
    null
  );
}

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
 * Uses Google Gemini API (gemini-2.5-flash) to:
 * 1. Understand what the business does from the directly fetched website text.
 * 2. Draft a concise, natural, personalised UK B2B outreach email for BrandForge.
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
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    throw new Error(
      "GEMINI_API_KEY (or GOOGLE_API_KEY) is not configured for email personalisation.",
    );
  }

  const model = process.env.OUTREACH_GEMINI_MODEL?.trim() || "gemini-2.5-flash";
  const offerAngle =
    input.offerAngle?.trim() ||
    "BrandForge scans your website and builds 2 free, ready-to-approve social media posts in your brand's voice (no credit card needed) at https://brand-forge.co.uk";

  const prompt = `You are writing a short, warm, human UK B2B outreach email on behalf of ${input.senderName} at BrandForge (https://brand-forge.co.uk).

Here is the real information about the local business:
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
   - Never sounds pushy, robotic, or overly salesy.

Return valid JSON ONLY with keys: "websiteSummary", "services", "subject", "bodyText".`;

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.45,
          maxOutputTokens: 900,
          responseMimeType: "application/json",
        },
      }),
    },
  );

  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    throw new Error(
      `Gemini API returned HTTP ${response.status}: ${errText.slice(0, 200)}`,
    );
  }

  const payload = (await response.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };
  const raw = payload.candidates?.[0]?.content?.parts
    ?.map((p) => p.text ?? "")
    .join("")
    .trim();
  if (!raw) throw new Error("Gemini returned an empty response.");

  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start === -1 || end <= start) {
    throw new Error("Gemini did not return valid JSON.");
  }

  const parsed = JSON.parse(raw.slice(start, end + 1)) as {
    websiteSummary?: unknown;
    services?: unknown;
    subject?: unknown;
    bodyText?: unknown;
  };

  const websiteSummary =
    typeof parsed.websiteSummary === "string" && parsed.websiteSummary.trim()
      ? parsed.websiteSummary.trim().slice(0, 500)
      : `${input.businessName} is a ${input.category ?? "local business"}${input.city ? ` in ${input.city}` : ""}.`;
  const services = Array.isArray(parsed.services)
    ? parsed.services
        .filter((s): s is string => typeof s === "string" && s.trim().length > 0)
        .map((s) => s.trim().slice(0, 80))
        .slice(0, 5)
    : [];
  const subject =
    typeof parsed.subject === "string" && parsed.subject.trim()
      ? parsed.subject.trim().slice(0, 140)
      : `Quick social media idea for ${input.businessName}`;
  const bodyText =
    typeof parsed.bodyText === "string" && parsed.bodyText.trim()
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
