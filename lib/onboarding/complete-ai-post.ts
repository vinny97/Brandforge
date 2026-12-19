import "server-only";

import { randomUUID } from "node:crypto";
import sharp from "sharp";

import { getServerEnvironment } from "@/lib/config/env";
import {
  CentralAiMediaRouter,
  type RoutedImageGenerationResult,
} from "@/lib/ai-media/router";
import type {
  ImageAspectRatio,
  GpuOwnershipContext,
  ImageGenerationModelKey,
  ImageQuality,
} from "@/lib/ai-media/types";
import type { GeneratedCreativeBrief, OutputFormat } from "@/lib/domain/types";
import { outputDimensions } from "@/lib/domain/types";

import {
  OnboardingVisualQualityError,
  reviewOnboardingAiVisual,
  type OnboardingVisualReview,
} from "./ai-visual-quality";

function onboardingImageRoute(modelKey: ImageGenerationModelKey, hasReference: boolean) {
  const env = getServerEnvironment();
  if (!hasReference && env.MODAL_ENABLED === "true" && env.IMAGE_PROVIDER === "modal") return { modelKey: "qwen-image-modal", preferredProvider: "modal" } as const;
  // Direct Qwen generation accepts text only. Preserve reference-image routes.
  if (!hasReference && !env.OPENROUTER_API_KEY && env.QWEN_CLOUD_API_KEY) {
    const usePro = modelKey === "qwen-image-3-pro" && env.QWEN_IMAGE_3_PRO_ENABLED === "true";
    return {
      modelKey: usePro ? "qwen-image-3-pro" : "qwen-image-3",
      preferredProvider: "qwen-cloud",
    } as const;
  }
  return { modelKey, preferredProvider: "openrouter" } as const;
}

function aspectRatioForOutputFormat(format: OutputFormat): ImageAspectRatio {
  const dims = outputDimensions[format];
  if (dims.width === dims.height) return "1:1";
  if (dims.width > dims.height) return "16:9";
  if (dims.height / dims.width >= 1.6) return "9:16";
  return "4:5";
}

/**
 * Last-resort provider chain for onboarding visuals. Most onboarding models
 * (riverflow-v2.5-fast, qwen-image-3-pro via OpenRouter) have a single
 * provider, so an OpenRouter timeout or outage fails the whole post. When the
 * preferred route fails, retry through qwen-image-3, whose chain starts with
 * the direct Qwen Cloud API — independent infrastructure. The last resort is
 * text-only: the Qwen Cloud direct endpoint cannot accept reference images,
 * so callers must pass a prompt without reference-image instructions.
 */
async function generateWithLastResort(input: {
  router: CentralAiMediaRouter;
  attempt: () => Promise<RoutedImageGenerationResult>;
  gpuContext?: GpuOwnershipContext;
  prompt: string;
  aspectRatio: ImageAspectRatio;
  quality: ImageQuality;
  idempotencyKey: string;
}): Promise<RoutedImageGenerationResult> {
  try {
    return await input.attempt();
  } catch (error) {
    console.warn(
      "Onboarding image route failed; retrying through the last-resort provider chain",
      {
        error: error instanceof Error ? error.message : String(error),
      },
    );
    return input.router.generateImage({
      gpuContext: input.gpuContext,
      modelKey: "qwen-image-3",
      prompt: input.prompt,
      aspectRatio: input.aspectRatio,
      quality: input.quality,
      idempotencyKey: `${input.idempotencyKey}:last-resort`,
    });
  }
}

function isCopyHeavyPromotionalPost(brief: GeneratedCreativeBrief): boolean {
  const combinedText = [
    brief.objective,
    brief.headline,
    brief.supportingCopy,
    brief.callToAction,
  ]
    .filter(Boolean)
    .join(" ");
  const hasOfferOrPriceSignal =
    /(\$|£|€|%|\boff\b|\bsale\b|\bpromo|\bdiscount\b|\boffer\b|\bdeal\b|\bfree\b|\bsave\b|\blimited\b|\bprice\b)/i.test(
      combinedText,
    );
  const visibleCopyLength = [
    brief.headline,
    brief.supportingCopy,
    brief.callToAction,
  ]
    .filter(Boolean)
    .join(" ").length;
  return hasOfferOrPriceSignal || visibleCopyLength >= 90;
}

export type OnboardingAiModelRoute =
  | "qwen-image-3-pro"
  | "riverflow-v2.5-fast"
  | "nano-banana";

export function selectOnboardingAiRoute(input: {
  tier: "PRIMARY" | "SECONDARY";
  brief: GeneratedCreativeBrief;
  hasReferenceImage: boolean;
}): OnboardingAiModelRoute {
  if (isCopyHeavyPromotionalPost(input.brief)) {
    return "qwen-image-3-pro";
  }
  if (input.hasReferenceImage && input.tier === "SECONDARY") {
    return "nano-banana";
  }
  return "riverflow-v2.5-fast";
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
      ? "Use the attached customer-approved reference image to preserve authentic subject matter, product details, logo integrity, palette, and atmosphere. Recontextualise cleanly without distorting the product or brand."
      : "Build an original art-directed visual from the confirmed business facts and visual brief.",
    `Render this small brand label clearly and legibly: "${input.businessName}".`,
    `Render this exact headline clearly and legibly: "${input.brief.headline}".`,
    input.brief.supportingCopy
      ? `Render this supporting line exactly and legibly: "${input.brief.supportingCopy}".`
      : "",
    input.brief.callToAction
      ? `Render this small CTA exactly and legibly: "${input.brief.callToAction}".`
      : "",
    "Use intentional hierarchy, generous spacing and high contrast. Spell every word, business name, and offer/price exactly as written. Do not add any other words, letters, numbers, logos, watermarks, UI, offers, prices, awards, reviews, testimonials, statistics or calls to action.",
    "Do not invent customers, staff, products, venue details, or business evidence. Avoid malformed hands, faces, body parts and obvious generated-image defects.",
  ]
    .filter(Boolean)
    .join(" ");
}

async function prepareReferenceImage(referenceImage?: {
  bytes: Uint8Array;
  mimeType: string;
}): Promise<{ bytes: Buffer; mimeType: string } | undefined> {
  if (!referenceImage?.bytes?.byteLength) return undefined;
  const resized = await sharp(referenceImage.bytes)
    .rotate()
    .resize({ width: 1280, height: 1280, fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 88 })
    .toBuffer();
  return { bytes: resized, mimeType: "image/jpeg" };
}

export async function generateCleanOnboardingBackground(input: {
  gpuContext?: GpuOwnershipContext;
  idempotencyKey?: string;
  outputFormat: OutputFormat;
  brand: {
    name: string;
    visualStyle?: string | null;
    primaryColour: string;
    accentColour: string;
  };
  brief: GeneratedCreativeBrief;
  referenceImage?: { bytes: Uint8Array; mimeType: string };
}) {
  const router = new CentralAiMediaRouter();
  const aspectRatio = aspectRatioForOutputFormat(input.outputFormat);
  const preparedRef = await prepareReferenceImage(input.referenceImage);
  const prompt = [
    `Create a clean, text-free 4:5 background photograph or editorial scene for ${input.brand.name}.`,
    `Visual concept: ${input.brief.visualConcept}.`,
    input.brand.visualStyle ? `Brand mood: ${input.brand.visualStyle}.` : "",
    `Palette inspired by ${input.brand.primaryColour} and ${input.brand.accentColour}.`,
    "Leave clean negative space for typography. Do NOT render any text, letters, numbers, logos, badges, or watermarks anywhere in the image.",
  ]
    .filter(Boolean)
    .join(" ");

  const generated = await generateWithLastResort({
    router,
    gpuContext: input.gpuContext,
    attempt: () =>
      router.generateImage({
        gpuContext: input.gpuContext,
        ...onboardingImageRoute("riverflow-v2.5-fast", Boolean(preparedRef)),
        prompt,
        referenceImage: preparedRef,
        aspectRatio,
        quality: "standard",
        idempotencyKey: input.idempotencyKey ?? `onboarding-fallback-bg:${randomUUID()}`,
      }),
    // The clean-background prompt never references the customer image, so the
    // same prompt is safe for the text-only last resort.
    prompt,
    aspectRatio,
    quality: "standard",
    idempotencyKey: input.idempotencyKey ?? `onboarding-fallback-bg:${randomUUID()}`,
  });
  const bytes = await sharp(generated.imageBuffer).png().toBuffer();
  const metadata = await sharp(bytes).metadata();
  return {
    bytes,
    width: metadata.width ?? 1080,
    height: metadata.height ?? 1350,
    model: generated.providerModelId,
    provider: generated.provider,
  };
}

export async function generateCompleteOnboardingAiPost(input: {
  gpuContext?: GpuOwnershipContext;
  idempotencyKey?: string;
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
  const preparedRef = await prepareReferenceImage(input.referenceImage);
  const promptInputs = {
    businessName: input.brand.name,
    visualStyle: input.brand.visualStyle,
    primaryColour: input.brand.primaryColour,
    accentColour: input.brand.accentColour,
    brief: input.brief,
  };
  const prompt = completePostPrompt({
    ...promptInputs,
    hasReferenceImage: Boolean(preparedRef),
  });
  // The last-resort chain is text-only (the direct Qwen Cloud endpoint cannot
  // accept reference images), so it uses the reference-free prompt variant.
  const textOnlyPrompt = completePostPrompt({
    ...promptInputs,
    hasReferenceImage: false,
  });

  const router = new CentralAiMediaRouter();
  const aspectRatio = aspectRatioForOutputFormat(input.outputFormat);
  const selectedRoute = selectOnboardingAiRoute({
    tier: input.tier,
    brief: input.brief,
    hasReferenceImage: Boolean(preparedRef),
  });

  let imageBuffer: Buffer;
  let providerModelId: string;
  let provider: string;
  let modelKeyUsed: string = selectedRoute;
  let requestedProvider: string;
  let fallbackUsed = false;
  let actualCostUsd = 0;
  let costIsFinal = false;
  let latencyMs = 0;

  if (selectedRoute === "nano-banana" && preparedRef) {
    try {
      const edited = await router.editImage({
        modelKey: "nano-banana",
        request: {
          instruction: prompt,
          taskType: "general",
          preserveTextAndLogos: true,
          quality: "high",
          sourceImageBuffer: preparedRef.bytes,
          sourceMimeType: preparedRef.mimeType,
          idempotencyKey: input.idempotencyKey ?? `onboarding-preview:${randomUUID()}`,
        },
      });
      imageBuffer = edited.imageBuffer;
      providerModelId = edited.providerModelId;
      provider = edited.provider;
      requestedProvider = edited.requestedProvider;
      fallbackUsed = edited.fallbackUsed;
      actualCostUsd = edited.actualCostUsd;
      costIsFinal = edited.costIsFinal;
      latencyMs = edited.latencyMs;
    } catch (error) {
      console.warn(
        "Onboarding Nano Banana edit unavailable, falling back to Riverflow V2.5 Fast with reference image",
        { error: error instanceof Error ? error.message : "UNKNOWN" },
      );
      const fallback = await generateWithLastResort({
        router,
        gpuContext: input.gpuContext,
        attempt: () =>
          router.generateImage({
            gpuContext: input.gpuContext,
            modelKey: "riverflow-v2.5-fast",
            preferredProvider: "openrouter",
            prompt,
            referenceImage: preparedRef,
            aspectRatio,
            quality: "high",
            idempotencyKey: input.idempotencyKey ?? `onboarding-preview:${randomUUID()}`,
          }),
        prompt: textOnlyPrompt,
        aspectRatio,
        quality: "high",
        idempotencyKey: input.idempotencyKey ?? `onboarding-preview:${randomUUID()}`,
      });
      imageBuffer = fallback.imageBuffer;
      providerModelId = fallback.providerModelId;
      provider = fallback.provider;
      modelKeyUsed = fallback.modelKey;
      requestedProvider = fallback.requestedProvider;
      fallbackUsed = true;
      actualCostUsd = fallback.actualCostUsd;
      costIsFinal = fallback.costIsFinal;
      latencyMs = fallback.latencyMs;
    }
  } else {
    const targetModel: ImageGenerationModelKey =
      selectedRoute === "qwen-image-3-pro"
        ? "qwen-image-3-pro"
        : "riverflow-v2.5-fast";
    const quality: ImageQuality =
      input.tier === "PRIMARY" ? "high" : "standard";
    const generated = await generateWithLastResort({
      router,
      gpuContext: input.gpuContext,
      attempt: () =>
        router.generateImage({
          gpuContext: input.gpuContext,
          ...onboardingImageRoute(targetModel, Boolean(preparedRef)),
          prompt,
          referenceImage: preparedRef,
          aspectRatio,
          quality,
          idempotencyKey: input.idempotencyKey ?? `onboarding-preview:${randomUUID()}`,
        }),
      prompt: textOnlyPrompt,
      aspectRatio,
      quality,
      idempotencyKey: input.idempotencyKey ?? `onboarding-preview:${randomUUID()}`,
    });
    imageBuffer = generated.imageBuffer;
    providerModelId = generated.providerModelId;
    provider = generated.provider;
    modelKeyUsed = generated.modelKey;
    requestedProvider = generated.requestedProvider;
    fallbackUsed = generated.fallbackUsed;
    actualCostUsd = generated.actualCostUsd;
    costIsFinal = generated.costIsFinal;
    latencyMs = generated.latencyMs;
  }

  const bytes = await sharp(imageBuffer).png().toBuffer();
  const metadata = await sharp(bytes).metadata();
  if (!metadata.width || !metadata.height)
    throw new Error("Onboarding AI image dimensions are missing.");

  let review: OnboardingVisualReview;
  let qaPassed = true;
  try {
    review = await reviewOnboardingAiVisual({
      image: bytes,
      mimeType: "image/png",
      businessName: input.brand.name,
      expectsEmbeddedCopy: true,
      headline: input.brief.headline,
      supportingCopy: input.brief.supportingCopy,
      cta: input.brief.callToAction,
    });
  } catch (error) {
    if (error instanceof OnboardingVisualQualityError) {
      qaPassed = false;
      review = error.review;
    } else {
      // QA infrastructure failure (reviewer down, unreadable response) must
      // not kill an otherwise generated visual. Route it through the
      // deterministic renderer correction instead of failing the whole post.
      console.warn("Onboarding visual QA unavailable; applying renderer correction", {
        error: error instanceof Error ? error.message : String(error),
      });
      qaPassed = false;
      review = {
        approved: false,
        score: 0,
        textReadable: false,
        textMatchesBrief: false,
        hasVisualArtifact: false,
        hasUnsupportedClaim: false,
        reasons: ["Visual QA was unavailable."],
      };
    }
  }

  return {
    bytes,
    width: metadata.width,
    height: metadata.height,
    model: providerModelId,
    qaPassed,
    review,
    usage: {
      provider,
      modelKey: modelKeyUsed,
      selectedRoute,
      requestedProvider,
      fallbackUsed,
      actualCostUsd,
      costIsFinal,
      latencyMs,
    },
  };
}
