import "server-only";
import sharp from "sharp";
import { z } from "zod";
import { AiMediaProviderError } from "@/lib/ai-media/errors";
import type { FetchLike } from "@/lib/ai-media/http";

export const qwenRequestSchema = z
  .object({
    prompt: z.string().trim().min(1).max(2000),
    aspect_ratio: z.enum(["1:1", "4:5", "9:16", "16:9"]).default("4:5"),
    seed: z.number().int().min(0).max(4294967295).optional(),
  })
  .strict();
export type GpuOutput = {
  bytes: Buffer;
  mimeType: string;
  width?: number;
  height?: number;
  model: string;
  latencyMs: number;
};
export function gpuError(
  code:
    | "CONFIGURATION"
    | "INVALID_REQUEST"
    | "FAILED"
    | "TIMEOUT"
    | "RATE_LIMITED",
  message: string,
) {
  return new AiMediaProviderError({
    code,
    provider: "modal",
    message,
    retryable: false,
    fallbackEligible: false,
  });
}
export function validateModalUrl(raw: string) {
  const url = new URL(raw);
  if (
    url.protocol !== "https:" ||
    !url.hostname.endsWith(".modal.run") ||
    url.username ||
    url.password ||
    url.port
  )
    throw gpuError(
      "CONFIGURATION",
      "Modal endpoint must be an HTTPS modal.run URL.",
    );
  return url;
}
export async function parseGpuResponse(
  response: Response,
  kind: "image" | "video",
  model: string,
  latencyMs: number,
): Promise<GpuOutput> {
  const mime = response.headers.get("content-type")?.split(";")[0];
  if (mime !== (kind === "image" ? "image/png" : "video/mp4"))
    throw gpuError("FAILED", "Modal returned an unexpected media type.");
  const maxBytes = kind === "image" ? 30 * 1024 * 1024 : 150 * 1024 * 1024;
  const reader = response.body?.getReader();
  if (!reader) throw gpuError("FAILED", "Modal returned no media.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes)
        throw gpuError("FAILED", "Modal output exceeds the media size limit.");
      chunks.push(value);
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
  const bytes = Buffer.concat(chunks);
  if (!bytes.length) throw gpuError("FAILED", "Modal returned empty media.");
  if (kind === "image") {
    if (
      !bytes
        .subarray(0, 8)
        .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
    )
      throw gpuError("FAILED", "Invalid PNG response.");
    const metadata = await sharp(bytes, {
      limitInputPixels: 40_000_000,
    }).metadata();
    if (!metadata.width || !metadata.height)
      throw gpuError("FAILED", "Unreadable image output.");
    for (const [header, actual] of [
      ["x-image-width", metadata.width],
      ["x-image-height", metadata.height],
    ] as const) {
      const reported = response.headers.get(header);
      if (reported && Number(reported) !== actual)
        throw gpuError(
          "FAILED",
          "Modal image dimensions do not match its headers.",
        );
    }
    return {
      bytes,
      mimeType: "image/png",
      width: metadata.width,
      height: metadata.height,
      model: response.headers.get("x-brandforge-model") || model,
      latencyMs,
    };
  }
  if (bytes.length < 12 || bytes.toString("ascii", 4, 8) !== "ftyp")
    throw gpuError("FAILED", "Invalid MP4 response.");
  return { bytes, mimeType: "video/mp4", model, latencyMs };
}

/** One POST only. Modal 303 result URLs are persisted before following with GET. */
export async function invokeModalHttp(input: {
  url: string;
  tokenId: string;
  tokenSecret: string;
  payload: Record<string, unknown>;
  kind: "image" | "video";
  model: string;
  timeoutMs: number;
  resumeUrl?: string;
  onResumeUrl: (url: string) => Promise<void>;
  fetchImpl?: FetchLike;
}): Promise<GpuOutput> {
  const origin = validateModalUrl(input.url).origin;
  if (!input.tokenId || !input.tokenSecret)
    throw gpuError(
      "CONFIGURATION",
      "Modal Proxy Auth credentials are required.",
    );
  let url = input.resumeUrl || input.url;
  let method = input.resumeUrl ? "GET" : "POST";
  const started = Date.now();
  try {
    for (let redirects = 0; redirects < 16; redirects++) {
      if (validateModalUrl(url).origin !== origin)
        throw gpuError("FAILED", "Rejected cross-origin Modal redirect.");
      const remaining = input.timeoutMs - (Date.now() - started);
      if (remaining <= 0)
        throw gpuError(
          "TIMEOUT",
          "Modal execution needs reconciliation; it will not be submitted again.",
        );
      const response = await (input.fetchImpl ?? fetch)(url, {
        method,
        redirect: "manual",
        signal: AbortSignal.timeout(remaining),
        headers: {
          "Modal-Key": input.tokenId,
          "Modal-Secret": input.tokenSecret,
          "Content-Type": "application/json",
        },
        ...(method === "POST" ? { body: JSON.stringify(input.payload) } : {}),
      });
      if (response.status === 303) {
        const location = response.headers.get("location");
        if (!location)
          throw gpuError("FAILED", "Missing Modal result location.");
        url = new URL(location, url).href;
        if (validateModalUrl(url).origin !== origin)
          throw gpuError("FAILED", "Rejected cross-origin Modal redirect.");
        await input.onResumeUrl(url);
        method = "GET";
        continue;
      }
      if (!response.ok)
        throw new AiMediaProviderError({
          code: "FAILED",
          provider: "modal",
          status: response.status,
          message: `Modal returned HTTP ${response.status}; execution will not be automatically resubmitted.`,
          retryable: false,
          fallbackEligible: false,
        });
      return await parseGpuResponse(
        response,
        input.kind,
        input.model,
        Date.now() - started,
      );
    }
    throw gpuError(
      "TIMEOUT",
      "Modal result is still pending; reconciliation is required.",
    );
  } catch (error) {
    if (error instanceof AiMediaProviderError) throw error;
    throw gpuError(
      "TIMEOUT",
      "Modal response was interrupted; execution will not be automatically resubmitted.",
    );
  }
}
