import "server-only";

import sharp from "sharp";

import { getServerEnvironment } from "@/lib/config/env";
import type { GeneratedCreativeBrief, OutputFormat } from "@/lib/domain/types";
import { outputDimensions } from "@/lib/domain/types";

import {
  reviewOnboardingAiVisual,
  type OnboardingVisualReview,
} from "./ai-visual-quality";

type OpenRouterImagePayload = {
  data?: Array<{ b64_json?: string }>;
  model?: string;
  usage?: Record<string, unknown>;
};

function completePostPrompt(input: {
  businessName: string;
  visualStyle?: string | null;
  primaryColour: string;
  accentColour: string;
  brief: GeneratedCreativeBrief;
  hasReferenceImage: boolean;
}) {
  return [
    `Create one finished premium 4:5 Instagram post for ${input.businessName}.`,
    `Topic: ${input.brief.objective}. Visual concept: ${input.brief.visualConcept}.`,
    input.visualStyle ? `Brand mood: ${input.visualStyle}.` : "",
    `Use a refined palette inspired by ${input.primaryColour} and ${input.accentColour}.`,
    input.hasReferenceImage
      ? "A customer-approved reference image is attached. Use it to preserve authentic visual cues, palette, subject matter and atmosphere. Do not present an external supporting image as the business's premises, people, products or proof."
      : "Build an original art-directed visual from the confirmed business facts and visual brief.",
    `Render this small brand label clearly and legibly: "${input.businessName}".`,
    `Render this exact headline clearly and legibly: "${input.brief.headline}".`,
    input.brief.supportingCopy
      ? `Render this supporting line exactly and legibly: "${input.brief.supportingCopy}".`
      : "",
    input.brief.callToAction
      ? `Render this small CTA exactly and legibly: "${input.brief.callToAction}".`
      : "",
    "Use intentional hierarchy, generous spacing and high contrast. Do not add any other words, letters, numbers, logos, watermarks, UI, offers, prices, awards, reviews, testimonials, statistics or calls to action.",
    "Do not invent customers, staff, products, venue details, or business evidence. Avoid malformed hands, faces, body parts and obvious generated-image defects.",
  ]
    .filter(Boolean)
    .join(" ");
}

export async function generateCompleteOnboardingAiPost(input: {
  tier: "PRIMARY" | "SECONDARY";
  outputFormat: OutputFormat;
  brand: {
    name: string;
    visualStyle?: string | null;
    primaryColour: string;
    accentColour: string;
  };
  brief: GeneratedCreativeBrief;
  /** Approved business imagery, reduced before sending to the image model. */
  referenceImage?: { bytes: Uint8Array; mimeType: string };
}) {
  const env = getServerEnvironment();
  if (!env.OPENROUTER_API_KEY)
    throw new Error("OpenRouter is required for the onboarding AI fallback.");
  const model =
    input.tier === "PRIMARY"
      ? env.ONBOARDING_PREVIEW_PRIMARY_IMAGE_MODEL
      : env.ONBOARDING_PREVIEW_SECONDARY_IMAGE_MODEL;
  const dimensions = outputDimensions[input.outputFormat];
  const inputReferences = input.referenceImage
    ? [
        `data:image/jpeg;base64,${(
          await sharp(input.referenceImage.bytes)
            .rotate()
            .resize({
              width: 1280,
              height: 1280,
              fit: "inside",
              withoutEnlargement: true,
            })
            .jpeg({ quality: 84 })
            .toBuffer()
        ).toString("base64")}`,
      ]
    : undefined;
  const response = await fetch("https://openrouter.ai/api/v1/images", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.OPENROUTER_API_KEY}`,
      "Content-Type": "application/json",
      ...(env.OPENROUTER_SITE_URL
        ? { "HTTP-Referer": env.OPENROUTER_SITE_URL }
        : {}),
      "X-Title": env.OPENROUTER_APP_NAME,
    },
    body: JSON.stringify({
      model,
      prompt: completePostPrompt({
        businessName: input.brand.name,
        visualStyle: input.brand.visualStyle,
        primaryColour: input.brand.primaryColour,
        accentColour: input.brand.accentColour,
        brief: input.brief,
        hasReferenceImage: Boolean(inputReferences?.length),
      }),
      size: `${dimensions.width}x${dimensions.height}`,
      n: 1,
      ...(inputReferences ? { input_references: inputReferences } : {}),
    }),
    signal: AbortSignal.timeout(120_000),
  });
  if (!response.ok)
    throw new Error(`OpenRouter onboarding image failed (${response.status}).`);
  const payload = (await response.json()) as OpenRouterImagePayload;
  const encoded = payload.data?.[0]?.b64_json;
  if (!encoded) throw new Error("OpenRouter returned no onboarding image.");
  const bytes = await sharp(Buffer.from(encoded, "base64")).png().toBuffer();
  const metadata = await sharp(bytes).metadata();
  if (!metadata.width || !metadata.height)
    throw new Error("OpenRouter onboarding image dimensions are missing.");
  const review: OnboardingVisualReview = await reviewOnboardingAiVisual({
    image: bytes,
    mimeType: "image/png",
    businessName: input.brand.name,
    expectsEmbeddedCopy: true,
    headline: input.brief.headline,
    supportingCopy: input.brief.supportingCopy,
    cta: input.brief.callToAction,
  });
  return {
    bytes,
    width: metadata.width,
    height: metadata.height,
    model: payload.model ?? model,
    review,
    usage: payload.usage ?? {},
  };
}
