import "server-only";

import RunwayML from "@runwayml/sdk";
import { getServerEnvironment } from "@/lib/config/env";

export const AI_VIDEO_QUALITY_TIERS = ["STANDARD", "BETTER"] as const;
export type AiVideoQualityTier = (typeof AI_VIDEO_QUALITY_TIERS)[number];

export const AI_VIDEO_PRODUCTS = ["CLIP", "REEL"] as const;
export type AiVideoProduct = (typeof AI_VIDEO_PRODUCTS)[number];

export type RunwayVideoSettings = {
  apiKey: string;
  model: "gen4_turbo" | "gen4.5";
  durationSeconds: number;
  ratio: "720:1280";
  maxClipsPerReel: number;
};

export function runwayVideoSettings(
  qualityTier: AiVideoQualityTier,
): RunwayVideoSettings {
  const env = getServerEnvironment();
  const apiKey = env.RUNWAY_API ?? env.RUNWAYML_API_SECRET;
  if (!apiKey)
    throw new Error(
      "AI video is not configured. Add RUNWAY_API before requesting a video.",
    );
  return {
    apiKey,
    model:
      qualityTier === "BETTER"
        ? env.RUNWAY_PREMIUM_VIDEO_MODEL
        : env.RUNWAY_VIDEO_MODEL,
    durationSeconds: env.RUNWAY_VIDEO_DURATION_SECONDS,
    ratio: env.RUNWAY_VIDEO_RATIO,
    maxClipsPerReel: env.RUNWAY_MAX_CLIPS_PER_REEL,
  };
}

export async function createRunwayImageToVideo(input: {
  qualityTier: AiVideoQualityTier;
  sourceImageUrl: string;
  promptText: string;
}) {
  const settings = runwayVideoSettings(input.qualityTier);
  const client = new RunwayML({ apiKey: settings.apiKey });
  const task =
    settings.model === "gen4.5"
      ? await client.imageToVideo.create({
          model: "gen4.5",
          promptImage: input.sourceImageUrl,
          promptText: input.promptText,
          ratio: settings.ratio,
          duration: settings.durationSeconds,
        })
      : await client.imageToVideo.create({
          model: "gen4_turbo",
          promptImage: input.sourceImageUrl,
          promptText: input.promptText,
          ratio: settings.ratio,
        });
  return {
    taskId: task.id,
    model: settings.model,
    durationSeconds: settings.durationSeconds,
    ratio: settings.ratio,
  };
}

export async function retrieveRunwayTask(taskId: string) {
  const settings = runwayVideoSettings("STANDARD");
  const client = new RunwayML({ apiKey: settings.apiKey });
  return client.tasks.retrieve(taskId);
}

export function safeRunwayFailureCode(value: unknown) {
  const normalized = String(value ?? "").toUpperCase();
  if (normalized.includes("MODERAT")) return "CONTENT_NOT_ELIGIBLE";
  if (normalized.includes("RATE")) return "PROVIDER_UNAVAILABLE";
  return "VIDEO_GENERATION_FAILED";
}
