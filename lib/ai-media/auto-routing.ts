import type {
  ImageGenerationModelKey,
  VideoGenerationModelKey,
} from "./types";

/**
 * Backend-managed model routing for non-admin users.
 *
 * BrandForge policy: end users never pick models or providers — the backend
 * auto-routes every interactive generation. Only internal admins
 * (INTERNAL_ADMIN_EMAILS) can override the model via AI Media Studio.
 *
 * Interactive (one-off) requests are served by API providers with fixed
 * per-image/per-second costs. The Modal GPU fleet is reserved for scheduled
 * batch workloads (weekly customer content packs) and admin overrides.
 */
export const AUTO_ROUTED_IMAGE_MODEL: ImageGenerationModelKey = "qwen-image-3";

export const AUTO_ROUTED_VIDEO_MODEL: VideoGenerationModelKey = "veo-3.1-fast";
