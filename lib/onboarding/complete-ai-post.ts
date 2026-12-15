import "server-only";

import { randomUUID } from "node:crypto";
import sharp from "sharp";

import { CentralAiMediaRouter } from "@/lib/ai-media/router";
import type { ImageAspectRatio } from "@/lib/ai-media/types";
import type { GeneratedCreativeBrief, OutputFormat } from "@/lib/domain/types";
import { outputDimensions } from "@/lib/domain/types";

import {
  reviewOnboardingAiVisual,
  type OnboardingVisualReview,
} from "./ai-visual-quality";

function aspectRatioForOutputFormat(format: OutputFormat): ImageAspectRatio {
  const dims = outputDimensions[format];
  if (dims.width === dims.height) return "1:1";
  if (dims.width > dims.height) return "16:9";
  if (dims.height / dims.width >= 1.6) return "9:16";
  return "4:5";
}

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
  const prompt = completePostPrompt({
    businessName: input.brand.name,
    visualStyle: input.brand.visualStyle,
    primaryColour: input.brand.primaryColour,
    accentColour: input.brand.accentColour,
    brief: input.brief,
    hasReferenceImage: Boolean(input.referenceImage),
  });

  const router = new CentralAiMediaRouter();
  const aspectRatio = aspectRatioForOutputFormat(input.outputFormat);
  const generated = await router.generateImage({
    modelKey: "qwen-image-3",
    prompt,
    aspectRatio,
    quality: input.tier === "PRIMARY" ? "high" : "standard",
    idempotencyKey: `onboarding-preview:${randomUUID()}`,
  });

  const bytes = await sharp(generated.imageBuffer).png().toBuffer();
  const metadata = await sharp(bytes).metadata();
  if (!metadata.width || !metadata.height)
    throw new Error("Onboarding AI image dimensions are missing.");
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
    model: generated.providerModelId,
    review,
    usage: {
      provider: generated.provider,
      modelKey: generated.modelKey,
      requestedProvider: generated.requestedProvider,
      fallbackUsed: generated.fallbackUsed,
      actualCostUsd: generated.actualCostUsd,
      costIsFinal: generated.costIsFinal,
      latencyMs: generated.latencyMs,
    },
  };
}
