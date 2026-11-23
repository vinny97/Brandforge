import "server-only";

import sharp from "sharp";

import { getServerEnvironment } from "@/lib/config/env";
import type { GeneratedCreativeBrief, OutputFormat } from "@/lib/domain/types";
import { outputDimensions } from "@/lib/domain/types";

import { reviewOnboardingAiVisual, type OnboardingVisualReview } from "./ai-visual-quality";

type OpenRouterImagePayload = {
  data?: Array<{ b64_json?: string }>;
  model?: string;
  usage?: Record<string, unknown>;
};

function copyForImage(brief: GeneratedCreativeBrief, businessName: string) {
  return [businessName, brief.headline, brief.supportingCopy, brief.callToAction]
    .filter((value): value is string => Boolean(value?.trim()))
    .map((value) => value.replace(/\s+/g, " ").trim())
    .slice(0, 4);
}

function completePostPrompt(input: {
  businessName: string;
  visualStyle?: string | null;
  primaryColour: string;
  accentColour: string;
  brief: GeneratedCreativeBrief;
}) {
  const visibleCopy = copyForImage(input.brief, input.businessName)
    .map((value) => `“${value}”`)
    .join("; ");
  return [
    `Create one premium 4:5 Instagram post for ${input.businessName}.`,
    `Topic: ${input.brief.objective}. Visual concept: ${input.brief.visualConcept}.`,
    input.visualStyle ? `Brand mood: ${input.visualStyle}.` : "",
    `Use a refined palette inspired by ${input.primaryColour} and ${input.accentColour}.`,
    `Render only this exact visible copy, with clear readable lettering: ${visibleCopy}.`,
    "Create a complete polished social post, with intentional hierarchy and generous spacing.",
    "Do not invent offers, prices, awards, reviews, testimonials, statistics, customers, staff, products, venue details, logos, watermarks, UI, or extra text.",
    "Avoid malformed hands, faces, body parts, warped letters, placeholder glyphs, and illegible text.",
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
}) {
  const env = getServerEnvironment();
  if (!env.OPENROUTER_API_KEY)
    throw new Error("OpenRouter is required for the onboarding AI fallback.");
  const model =
    input.tier === "PRIMARY"
      ? env.ONBOARDING_PREVIEW_PRIMARY_IMAGE_MODEL
      : env.ONBOARDING_PREVIEW_SECONDARY_IMAGE_MODEL;
  const dimensions = outputDimensions[input.outputFormat];
  const response = await fetch("https://openrouter.ai/api/v1/images", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.OPENROUTER_API_KEY}`,
      "Content-Type": "application/json",
      ...(env.OPENROUTER_SITE_URL ? { "HTTP-Referer": env.OPENROUTER_SITE_URL } : {}),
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
      }),
      size: `${dimensions.width}x${dimensions.height}`,
      n: 1,
    }),
    signal: AbortSignal.timeout(120_000),
  });
  if (!response.ok) throw new Error(`OpenRouter onboarding image failed (${response.status}).`);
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
