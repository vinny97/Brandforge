import "server-only";

import sharp from "sharp";
import { z } from "zod";

import { getServerEnvironment } from "@/lib/config/env";

const visualReviewSchema = z.object({
  approved: z.boolean(),
  score: z.number().min(0).max(1),
  textReadable: z.boolean(),
  textMatchesBrief: z.boolean(),
  hasVisualArtifact: z.boolean(),
  hasUnsupportedClaim: z.boolean(),
  reasons: z.array(z.string().min(2).max(180)).max(8),
});

export type OnboardingVisualReview = z.infer<typeof visualReviewSchema>;

export class OnboardingVisualQualityError extends Error {
  constructor(readonly review: OnboardingVisualReview) {
    super(`AI visual review rejected the preview: ${review.reasons.join(", ")}`);
    this.name = "OnboardingVisualQualityError";
  }
}

function imageDataUrl(bytes: Uint8Array, mimeType: string) {
  return `data:${mimeType};base64,${Buffer.from(bytes).toString("base64")}`;
}

/** Rejects a complete AI post when its embedded copy or imagery is not fit to show. */
export async function reviewOnboardingAiVisual(input: {
  image: Uint8Array;
  mimeType: string;
  businessName: string;
  /** Most onboarding imagery is a background; copy is layered by BrandForge. */
  expectsEmbeddedCopy?: boolean;
  headline?: string;
  supportingCopy?: string | null;
  cta?: string;
}) {
  const env = getServerEnvironment();
  if (!env.OPENROUTER_API_KEY)
    throw new Error("OpenRouter is required to review an onboarding AI visual.");
  const metadata = await sharp(input.image).metadata();
  if (!metadata.width || !metadata.height || metadata.width < 768 || metadata.height < 960)
    throw new Error("AI visual output is below the required onboarding resolution.");

  const expectedText = [input.businessName, input.headline, input.supportingCopy, input.cta]
    .filter(Boolean)
    .join(" | ");
  const expectsEmbeddedCopy = input.expectsEmbeddedCopy !== false;
  const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.OPENROUTER_API_KEY}`,
      "Content-Type": "application/json",
      ...(env.OPENROUTER_SITE_URL ? { "HTTP-Referer": env.OPENROUTER_SITE_URL } : {}),
      "X-Title": env.OPENROUTER_APP_NAME,
    },
    body: JSON.stringify({
      model: env.ONBOARDING_VISUAL_QA_MODEL,
      temperature: 0,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content:
            "You are BrandForge's strict visual quality reviewer. Reject unreadable or misspelled text, missing-glyph boxes, warped letters, malformed hands/faces/bodies, invented logos or signs, false business claims, watermarks, and obvious generated-image defects. Only approve a polished customer-facing social post.",
        },
        {
          role: "user",
          content: [
            {
              type: "text",
              text: expectsEmbeddedCopy
                ? `Review this onboarding post for ${input.businessName}. Expected visible copy (small stylistic omissions are okay): ${expectedText}. Return JSON with approved, score, textReadable, textMatchesBrief, hasVisualArtifact, hasUnsupportedClaim, reasons.`
                : `Review this background visual for ${input.businessName}. It must contain no readable text, logos, watermarks, UI or invented business claims. Focus on composition, clean negative space, and malformed or implausible visual details. Return JSON with approved, score, textReadable, textMatchesBrief, hasVisualArtifact, hasUnsupportedClaim, reasons.`,
            },
            { type: "image_url", image_url: { url: imageDataUrl(input.image, input.mimeType) } },
          ],
        },
      ],
    }),
    signal: AbortSignal.timeout(90_000),
  });
  if (!response.ok) throw new Error(`Onboarding visual review failed (${response.status}).`);
  const payload = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
  const content = payload.choices?.[0]?.message?.content;
  if (!content) throw new Error("Onboarding visual review returned no result.");
  const review = visualReviewSchema.parse(JSON.parse(content));
  if (
    !review.approved ||
    review.score < 0.8 ||
    (expectsEmbeddedCopy && (!review.textReadable || !review.textMatchesBrief)) ||
    review.hasVisualArtifact ||
    review.hasUnsupportedClaim
  )
    throw new OnboardingVisualQualityError(review);
  return review;
}
