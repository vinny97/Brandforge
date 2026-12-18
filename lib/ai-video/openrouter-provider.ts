import "server-only";

import { getServerEnvironment } from "@/lib/config/env";

export const OPENROUTER_VIDEO_MODELS = {
  WAN_3_0: "alibaba/wan-3.0",
  WAN_3_0_PRIME: "alibaba/wan-3.0-prime",
} as const;
export type OpenRouterVideoModel = keyof typeof OPENROUTER_VIDEO_MODELS;

type OpenRouterVideoJob = {
  id: string;
  polling_url: string;
  status: "pending" | "in_progress" | "completed" | "failed" | "cancelled" | "expired";
  error?: string;
  unsigned_urls?: string[];
  urls?: string[];
  usage?: { cost?: number };
};

function getOpenRouterSettings() {
  const env = getServerEnvironment();
  if (!env.OPENROUTER_API_KEY)
    throw new Error("AI video is not configured. Add OPENROUTER_API_KEY before requesting a Wan video.");
  return {
    apiKey: env.OPENROUTER_API_KEY,
    durationSeconds: env.OPENROUTER_VIDEO_DURATION_SECONDS,
  };
}

async function openRouterRequest<T>(url: string, init: RequestInit): Promise<T> {
  const { apiKey } = getOpenRouterSettings();
  const parsed = new URL(url);
  if (!parsed.hostname.endsWith(".openrouter.ai") && parsed.hostname !== "openrouter.ai")
    throw new Error("OpenRouter returned an invalid video job address.");
  const response = await fetch(parsed, {
    ...init,
    headers: {
      Authorization: `Bearer ${apiKey}`,
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...init.headers,
    },
    signal: AbortSignal.timeout(60_000),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = typeof payload?.error?.message === "string" ? payload.error.message : `HTTP ${response.status}`;
    throw new Error(`OpenRouter video request failed: ${message}`);
  }
  return payload as T;
}

export function estimatedOpenRouterVideoCost(model: OpenRouterVideoModel, durationSeconds: number) {
  const env = getServerEnvironment();
  const rate = model === "WAN_3_0"
    ? env.OPENROUTER_WAN_3_COST_PER_SECOND
    : env.OPENROUTER_WAN_3_PRIME_COST_PER_SECOND;
  return Number((rate * durationSeconds).toFixed(4));
}

export async function createOpenRouterImageToVideo(input: {
  model: OpenRouterVideoModel;
  sourceImageUrl: string;
  promptText: string;
}) {
  const settings = getOpenRouterSettings();
  const response = await openRouterRequest<OpenRouterVideoJob>("https://openrouter.ai/api/v1/videos", {
    method: "POST",
    body: JSON.stringify({
      model: OPENROUTER_VIDEO_MODELS[input.model],
      prompt: input.promptText,
      duration: settings.durationSeconds,
      resolution: "720p",
      aspect_ratio: "9:16",
      generate_audio: false,
      frame_images: [{
        type: "image_url",
        image_url: { url: input.sourceImageUrl },
        frame_type: "first_frame",
      }],
    }),
  });
  return {
    taskId: response.id,
    taskUrl: response.polling_url,
    model: OPENROUTER_VIDEO_MODELS[input.model],
    durationSeconds: settings.durationSeconds,
    ratio: "720:1280" as const,
  };
}

export async function retrieveOpenRouterVideoTask(taskUrl: string) {
  return openRouterRequest<OpenRouterVideoJob>(taskUrl, { method: "GET" });
}

export async function downloadOpenRouterVideo(url: string) {
  const { apiKey } = getOpenRouterSettings();
  const parsed = new URL(url);
  if (!parsed.hostname.endsWith(".openrouter.ai") && parsed.hostname !== "openrouter.ai")
    throw new Error("OpenRouter returned an invalid video download address.");
  const response = await fetch(parsed, {
    headers: { Authorization: `Bearer ${apiKey}` },
    signal: AbortSignal.timeout(60_000),
  });
  if (!response.ok) throw new Error(`OpenRouter video download failed: HTTP ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
}

export function safeOpenRouterVideoFailureCode(value: unknown) {
  const normalized = String(value ?? "").toUpperCase();
  if (normalized.includes("MODERAT")) return "CONTENT_NOT_ELIGIBLE";
  if (normalized.includes("RATE") || normalized.includes("UNAVAILABLE")) return "PROVIDER_UNAVAILABLE";
  return "VIDEO_GENERATION_FAILED";
}
