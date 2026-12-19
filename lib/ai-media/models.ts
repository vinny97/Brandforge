import type {
  ImageAspectRatio,
  ImageDimensions,
  ImageEditModelCatalogEntry,
  ImageEditModelKey,
  ImageEditTaskType,
  ImageGenerationModelKey,
  ImageModelCatalogEntry,
  ImageQuality,
  VideoGenerationModelKey,
  VideoModelCatalogEntry,
} from "./types";

/**
 * Approved Image Generation Catalog.
 * Do NOT add models or providers outside the approved BrandForge specification.
 */
export const IMAGE_GENERATION_MODELS: Record<
  ImageGenerationModelKey,
  ImageModelCatalogEntry
> = {
  "qwen-image-modal": {
    key: "qwen-image-modal", label: "Qwen Image (GPU)", purpose: "Image generation on the existing Qwen Image deployment",
    defaultProvider: "modal", supportedProviders: ["modal"], supportedAspectRatios: ["1:1", "4:5", "9:16", "16:9"],
    supportedQualities: ["standard"], creditAction: "AI_MEDIA_IMAGE_STANDARD", estimatedCostUsdByProvider: {}, gpu: "H100",
  },
  "riverflow-v2.5-fast": {
    key: "riverflow-v2.5-fast",
    label: "Riverflow v2.5 Fast",
    purpose:
      "Primary production: branded social visuals, product scenes, and reference-image work via OpenRouter",
    defaultProvider: "openrouter",
    supportedProviders: ["openrouter"],
    supportedAspectRatios: ["1:1", "4:5", "9:16", "16:9"],
    supportedQualities: ["standard", "high"],
    creditAction: "AI_MEDIA_IMAGE_STANDARD",
    estimatedCostUsdByProvider: {
      openrouter: 0.019,
    },
  },
  "flux-3-1-image": {
    key: "flux-3-1-image",
    label: "FLUX 3.1 Image",
    purpose:
      "Cheap draft generator: generate several fast visual directions before selecting one via OpenRouter",
    defaultProvider: "openrouter",
    supportedProviders: ["openrouter"],
    supportedAspectRatios: ["1:1", "4:5", "9:16", "16:9"],
    supportedQualities: ["standard"],
    creditAction: "AI_MEDIA_IMAGE_TURBO",
    estimatedCostUsdByProvider: {
      openrouter: 0.0075,
    },
  },
  "recraft-v4.1-flash-v2": {
    key: "recraft-v4.1-flash-v2",
    label: "Recraft v4.1 Flash v2",
    purpose:
      "Graphic/offer creative: clean marketing graphics, colour-controlled visuals, simple ad concepts via OpenRouter",
    defaultProvider: "openrouter",
    supportedProviders: ["openrouter"],
    supportedAspectRatios: ["1:1", "4:5", "9:16", "16:9"],
    supportedQualities: ["standard", "high"],
    creditAction: "AI_MEDIA_IMAGE_STANDARD",
    estimatedCostUsdByProvider: {
      openrouter: 0.007,
    },
  },
  "seedream-5-0-flash": {
    key: "seedream-5-0-flash",
    label: "Seedream 5.0 Flash",
    purpose:
      "Image editing fallback: rework customer photos, references, or improve a near-miss generation via OpenRouter",
    defaultProvider: "openrouter",
    supportedProviders: ["openrouter"],
    supportedAspectRatios: ["1:1", "4:5", "9:16", "16:9"],
    supportedQualities: ["standard", "high"],
    creditAction: "AI_MEDIA_IMAGE_STANDARD",
    estimatedCostUsdByProvider: {
      openrouter: 0.018,
    },
  },
  "qwen-image-3": {
    key: "qwen-image-3",
    label: "Qwen Image 3",
    purpose: "Primary image generation (Qwen Cloud default, OpenRouter fallback)",
    defaultProvider: "qwen-cloud",
    supportedProviders: ["qwen-cloud", "openrouter"],
    supportedAspectRatios: ["1:1", "4:5", "9:16", "16:9"],
    supportedQualities: ["standard", "high"],
    creditAction: "AI_MEDIA_IMAGE_STANDARD",
    estimatedCostUsdByProvider: {
      "qwen-cloud": 0.025,
      openrouter: 0.032,
    },
  },
  "qwen-image-3-pro": {
    key: "qwen-image-3-pro",
    label: "Qwen Image 3 Pro",
    purpose:
      "Premium text/detail mode: detailed promotional art or when text inside the image is important (Qwen Cloud / OpenRouter)",
    defaultProvider: "qwen-cloud",
    supportedProviders: ["qwen-cloud", "openrouter"],
    supportedAspectRatios: ["1:1", "4:5", "9:16", "16:9"],
    supportedQualities: ["high", "premium"],
    creditAction: "AI_MEDIA_IMAGE_PREMIUM",
    estimatedCostUsdByProvider: {
      "qwen-cloud": 0.055,
      openrouter: 0.04,
    },
  },
  "qwen-image-2.1-turbo": {
    key: "qwen-image-2.1-turbo",
    label: "Qwen Image 2.1 Turbo",
    purpose: "Lower-cost fast image generation via OpenRouter",
    defaultProvider: "openrouter",
    supportedProviders: ["openrouter"],
    supportedAspectRatios: ["1:1", "4:5", "9:16", "16:9"],
    supportedQualities: ["standard"],
    creditAction: "AI_MEDIA_IMAGE_TURBO",
    estimatedCostUsdByProvider: {
      openrouter: 0.012,
    },
  },
};

/**
 * Approved Image Editing Catalog.
 * Ideogram must remain hosted API only (never self-hosted) and requires commercial license approval.
 * RunPod-based editors (Seedream 4.0 Edit, Qwen Image Edit 2511) were removed; Nano Banana is the default editor.
 */
export const IMAGE_EDIT_MODELS: Record<
  ImageEditModelKey,
  ImageEditModelCatalogEntry
> = {
  "ideogram-4.6-precise-edit": {
    key: "ideogram-4.6-precise-edit",
    label: "Ideogram 4.6 Precise Edit",
    purpose: "Advanced editing, precise changes, and text/logo preservation",
    provider: "ideogram",
    supportedTaskTypes: [
      "text_logo_preserving",
      "product_replace",
      "object_removal",
      "object_addition",
      "background_change",
      "general",
    ],
    supportsQualitySelection: true,
    requiresCommercialLicenseApproval: true,
    creditAction: "AI_MEDIA_EDIT_ADVANCED",
    estimatedCostUsd: 0.065,
  },
  "nano-banana": {
    key: "nano-banana",
    label: "Nano Banana",
    purpose: "Advanced instruction-driven image editing via Google Gemini API",
    provider: "google",
    supportedTaskTypes: [
      "general",
      "background_change",
      "product_replace",
      "object_removal",
      "object_addition",
      "color_change",
      "lighting_improvement",
      "style_transfer",
      "text_logo_preserving",
    ],
    supportsQualitySelection: true,
    creditAction: "AI_MEDIA_EDIT_ADVANCED",
    estimatedCostUsd: 0.045,
  },
};

/**
 * Approved Video Generation Catalog.
 * Google Veo 3.1 (Lite, Fast, Standard) + Modal GPU deployments (LTX, Wan 5B, Wan A14B).
 * RunPod video models (MiniMax Hailuo 02, Wan 2.2/2.5/2.6, Seedance 1.5 Pro) were removed.
 */
export const VIDEO_GENERATION_MODELS: Record<
  VideoGenerationModelKey,
  VideoModelCatalogEntry
> = {
  "ltx-video-modal": {
    key: "ltx-video-modal", label: "LTX Video (GPU)", purpose: "Animate an owned image using the existing GPU deployment", provider: "modal",
    supportedModes: ["image_to_video"], supportedDurationsSeconds: [4,5], defaultDurationSeconds: 4,
    supportedAspectRatios: ["16:9", "9:16", "1:1"], creditAction: "AI_MEDIA_VIDEO_LITE", estimatedCostUsdPerSecond: 0.03,
    endpointCapabilitiesVerified: false, gpu: "H100",
  },
  "wan-i2v-modal": {
    key: "wan-i2v-modal", label: "Wan 2.2 5B (GPU)", purpose: "Animate an owned image using the existing GPU deployment", provider: "modal",
    supportedModes: ["image_to_video"], supportedDurationsSeconds: [4,5], defaultDurationSeconds: 4,
    supportedAspectRatios: ["16:9", "9:16", "1:1"], creditAction: "AI_MEDIA_VIDEO_LITE", estimatedCostUsdPerSecond: 0.03,
    endpointCapabilitiesVerified: false, gpu: "A100-80GB",
  },
  "wan-a14b-modal": {
    key: "wan-a14b-modal", label: "Wan 2.2 A14B (GPU)", purpose: "Animate an owned image using the existing GPU deployment", provider: "modal",
    supportedModes: ["image_to_video"], supportedDurationsSeconds: [4,5], defaultDurationSeconds: 4,
    supportedAspectRatios: ["16:9", "9:16", "1:1"], creditAction: "AI_MEDIA_VIDEO_LITE", estimatedCostUsdPerSecond: 0.03,
    endpointCapabilitiesVerified: false, gpu: "H200",
  },
  "veo-3.1-lite": {
    key: "veo-3.1-lite",
    label: "Veo 3.1 Lite",
    purpose: "Cost-efficient Google Veo video generation",
    provider: "google-veo",
    supportedModes: ["image_to_video", "text_to_video"],
    supportedDurationsSeconds: [4, 6, 8],
    defaultDurationSeconds: 5,
    supportedAspectRatios: ["16:9", "9:16"],
    creditAction: "AI_MEDIA_VIDEO_LITE",
    estimatedCostUsdPerSecond: 0.05,
    endpointCapabilitiesVerified: true,
  },
  "veo-3.1-fast": {
    key: "veo-3.1-fast",
    label: "Veo 3.1 Fast",
    purpose: "Fast turnaround Google Veo video generation",
    provider: "google-veo",
    supportedModes: ["image_to_video", "text_to_video"],
    supportedDurationsSeconds: [4, 6, 8],
    defaultDurationSeconds: 6,
    supportedAspectRatios: ["16:9", "9:16"],
    creditAction: "AI_MEDIA_VIDEO_FAST",
    estimatedCostUsdPerSecond: 0.1,
    endpointCapabilitiesVerified: true,
  },
  "veo-3.1-standard": {
    key: "veo-3.1-standard",
    label: "Veo 3.1 Standard",
    purpose: "High-fidelity Google Veo video generation",
    provider: "google-veo",
    supportedModes: ["image_to_video", "text_to_video"],
    supportedDurationsSeconds: [4, 6, 8],
    defaultDurationSeconds: 6,
    supportedAspectRatios: ["16:9", "9:16"],
    creditAction: "AI_MEDIA_VIDEO_STANDARD",
    estimatedCostUsdPerSecond: 0.2,
    endpointCapabilitiesVerified: true,
  },
};

export function resolveImageDimensions(
  aspectRatio: ImageAspectRatio,
  quality: ImageQuality = "standard",
): ImageDimensions {
  const scale = quality === "premium" ? 1.25 : 1;
  switch (aspectRatio) {
    case "1:1":
      return {
        width: Math.round(1024 * scale),
        height: Math.round(1024 * scale),
        aspectRatio,
        orientation: "square",
      };
    case "4:5":
      return {
        width: Math.round(896 * scale),
        height: Math.round(1120 * scale),
        aspectRatio,
        orientation: "portrait",
      };
    case "9:16":
      return {
        width: Math.round(768 * scale),
        height: Math.round(1344 * scale),
        aspectRatio,
        orientation: "portrait",
      };
    case "16:9":
      return {
        width: Math.round(1344 * scale),
        height: Math.round(768 * scale),
        aspectRatio,
        orientation: "landscape",
      };
  }
}

/**
 * Recommends the best approved image-editing model.
 * Nano Banana (Google Gemini) is the default editor; Ideogram 4.6 is used for
 * text/logo-preserving work when its API key and commercial license are approved.
 */
export function selectRecommendedEditModel(input: {
  taskType: ImageEditTaskType;
  quality: ImageQuality;
  preserveTextAndLogos?: boolean;
  ideogramAvailable?: boolean;
}): ImageEditModelKey {
  if (input.preserveTextAndLogos || input.taskType === "text_logo_preserving") {
    return input.ideogramAvailable ? "ideogram-4.6-precise-edit" : "nano-banana";
  }
  return "nano-banana";
}
