import "server-only";

import sharp from "sharp";
import { getServerEnvironment } from "@/lib/config/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export type AiReferenceRecreateInput = {
  /** Image 1: Winning reference ad bytes (for layout, lighting, typography hierarchy) */
  referenceAdBytes: Uint8Array;
  referenceAdMimeType?: string;
  /** Image 2: Customer's real product/business photo bytes */
  brandPhotoBytes: Uint8Array;
  brandPhotoMimeType?: string;
  brandName: string;
  headline: string;
  subheadline?: string;
  cta?: string;
  badge?: string;
  primaryColor?: string;
  accentColor?: string;
  aspectRatio?: "4:5" | "1:1" | "9:16";
  preferredTier?: "flagship" | "fast";
  extraDirection?: string;
  apiKey?: string;
};

export type AiReferenceRecreateResult = {
  bytes: Buffer;
  mimeType: string;
  width: number;
  height: number;
  modelUsed: string;
  latencyMs: number;
};

const OPENROUTER_RECREATE_MODELS_FLAGSHIP: Array<{
  model: string;
  modalities: string[];
}> = [
  { model: "google/gemini-nano-banana-3", modalities: ["image", "text"] },
  { model: "google/gemini-3.1-flash-image", modalities: ["image", "text"] },
  { model: "openai/gpt-5.4-image-2", modalities: ["image", "text"] },
  { model: "google/gemini-nano-banana-2.1", modalities: ["image", "text"] },
  { model: "google/gemini-2.5-flash-image", modalities: ["image", "text"] },
];

const OPENROUTER_RECREATE_MODELS_FAST: Array<{
  model: string;
  modalities: string[];
}> = [
  { model: "google/gemini-3.1-flash-image", modalities: ["image", "text"] },
  { model: "google/gemini-nano-banana-3", modalities: ["image", "text"] },
  { model: "openai/gpt-5.4-image-2", modalities: ["image", "text"] },
  { model: "google/gemini-nano-banana-2.1", modalities: ["image", "text"] },
  { model: "google/gemini-2.5-flash-image", modalities: ["image", "text"] },
];

function buildReferenceRecreatePrompt(input: AiReferenceRecreateInput): string {
  const aspectLabel =
    input.aspectRatio === "9:16"
      ? "9:16 vertical story"
      : input.aspectRatio === "1:1"
        ? "1:1 square feed post"
        : "4:5 vertical Instagram/Meta ad";

  const genericCtas = new Set([
    "learn more",
    "discover more",
    "find out more",
    "click here",
    "read more",
  ]);
  const cleanCta =
    input.cta && !genericCtas.has(input.cta.trim().toLowerCase())
      ? input.cta.trim()
      : null;

  const copyLines = [
    `Headline: ${input.headline}`,
    input.subheadline ? `Subheadline: ${input.subheadline}` : null,
    input.badge ? `Short Label (optional, subtle): ${input.badge}` : null,
    cleanCta ? `Optional Subtle Footer/CTA (only if it fits the reference naturally): ${cleanCta}` : null,
  ]
    .filter(Boolean)
    .join("\n");

  return [
    `You are a senior creative director designing a scroll-stopping ${aspectLabel} for ${input.brandName}.`,
    `IMAGE 1 is the REFERENCE AD LAYOUT: borrow its visual composition, lighting polish, editorial typography hierarchy, negative space, and agency art direction.`,
    `IMAGE 2 is the CUSTOMER'S REAL BUSINESS/PRODUCT PHOTO: make this exact real subject the unmistakable hero of the visual. Enhance lighting, depth, and colour grading to studio quality without inventing a different product or distorting the subject. Do NOT keep any brand name, logo, watermark, or text from Image 1.`,
    ``,
    `REQUIREMENTS:`,
    `- Completely replace ALL text, logos, and products from Image 1 with ${input.brandName}'s real photo (Image 2) and the exact copy below.`,
    `- Brand palette guidance: primary ${input.primaryColor || "#18181B"}, accent ${input.accentColor || "#EA5837"}. Use these tastefully (subtle editorial accents, typography contrast, or framing — never garish neon overlays).`,
    `- Crisp, legible, perfectly spelled editorial typography with zero gibberish, doubled words, or warped letters.`,
    `- Keep it clean and authentic to a real high-end Instagram brand feed: do NOT add random corner brand-name watermarks, category pills, or cheesy "Reserve a table" / "Learn more" buttons unless organically integrated into the design.`,
    `- Studio-grade lighting, natural shadows, generous breathing room — NEVER a cheap translucent box slapped over a photo.`,
    input.extraDirection ? `- Extra direction: ${input.extraDirection}` : null,
    ``,
    `EXACT COPY TO RENDER:`,
    copyLines,
  ]
    .filter((line) => line !== null)
    .join("\n");
}

async function normalizeImageToDataUri(bytes: Uint8Array, mimeType?: string): Promise<string> {
  // Keep payload lean (< 1.5MB) and clean JPEG for reliable multimodal upload
  const normalized = await sharp(bytes)
    .rotate()
    .resize({ width: 1280, height: 1280, fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 88 })
    .toBuffer();
  void mimeType;
  return `data:image/jpeg;base64,${normalized.toString("base64")}`;
}

function extractImageUrlFromOpenRouterPayload(payload: unknown): {
  dataUrl: string;
  mimeType: string;
} | null {
  if (!payload || typeof payload !== "object") return null;
  const root = payload as Record<string, unknown>;

  // 1. Standard OpenRouter /chat/completions image output: choices[0].message.images
  const choices = Array.isArray(root.choices) ? root.choices : [];
  for (const choice of choices) {
    const msg = (choice as Record<string, unknown>)?.message as
      | Record<string, unknown>
      | undefined;
    if (!msg) continue;

    const images = Array.isArray(msg.images) ? msg.images : [];
    for (const img of images) {
      if (typeof img === "string" && img.trim()) {
        return { dataUrl: img.trim(), mimeType: "image/png" };
      }
      if (img && typeof img === "object") {
        const rec = img as Record<string, unknown>;
        const imageUrl = rec.image_url as Record<string, unknown> | string | undefined;
        const url =
          typeof imageUrl === "string"
            ? imageUrl
            : typeof imageUrl?.url === "string"
              ? imageUrl.url
              : typeof rec.url === "string"
                ? rec.url
                : typeof rec.b64_json === "string"
                  ? `data:image/png;base64,${rec.b64_json}`
                  : null;
        if (url) return { dataUrl: url, mimeType: "image/png" };
      }
    }

    // 2. Multimodal content array parts
    if (Array.isArray(msg.content)) {
      for (const part of msg.content) {
        if (!part || typeof part !== "object") continue;
        const rec = part as Record<string, unknown>;
        const imageUrl = rec.image_url as Record<string, unknown> | string | undefined;
        const url =
          typeof imageUrl === "string"
            ? imageUrl
            : typeof imageUrl?.url === "string"
              ? imageUrl.url
              : typeof rec.url === "string"
                ? rec.url
                : null;
        if (url) return { dataUrl: url, mimeType: "image/png" };
      }
    }
  }

  // 3. OpenRouter /images/generations style: data[0].b64_json or data[0].url
  const dataArr = Array.isArray(root.data) ? root.data : [];
  for (const item of dataArr) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    if (typeof rec.b64_json === "string" && rec.b64_json.trim()) {
      return {
        dataUrl: `data:image/png;base64,${rec.b64_json.trim()}`,
        mimeType: "image/png",
      };
    }
    if (typeof rec.url === "string" && rec.url.trim()) {
      return { dataUrl: rec.url.trim(), mimeType: "image/png" };
    }
  }
  return null;
}

/**
 * True multi-image AI Reference Recreate: sends BOTH a winning ad reference
 * (Image 1) and the customer's real product/business photo (Image 2) to
 * OpenRouter's Riverflow image models to generate an agency-grade ad.
 */
export async function recreateAdFromReference(
  input: AiReferenceRecreateInput,
): Promise<AiReferenceRecreateResult> {
  const startedAt = Date.now();
  const env = getServerEnvironment();
  const apiKey = input.apiKey?.trim() || env.OPENROUTER_API_KEY?.trim();

  if (!apiKey) {
    throw new Error(
      "OPENROUTER_API_KEY is required for Multi-Image AI Reference Recreate.",
    );
  }

  const [refDataUri, brandDataUri] = await Promise.all([
    normalizeImageToDataUri(input.referenceAdBytes, input.referenceAdMimeType),
    normalizeImageToDataUri(input.brandPhotoBytes, input.brandPhotoMimeType),
  ]);

  const prompt = buildReferenceRecreatePrompt(input);
  const aspectRatio = input.aspectRatio ?? "4:5";
  const errors: string[] = [];

  const modelChain =
    input.preferredTier === "fast"
      ? OPENROUTER_RECREATE_MODELS_FAST
      : OPENROUTER_RECREATE_MODELS_FLAGSHIP;

  for (const { model, modalities } of modelChain) {
    try {
      const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
          "HTTP-Referer": "https://brand-forge.co.uk",
          "X-Title": "BrandForge Studio Reference Recreate",
        },
        body: JSON.stringify({
          model,
          modalities,
          image_config: {
            aspect_ratio: aspectRatio,
          },
          messages: [
            {
              role: "user",
              content: [
                { type: "text", text: prompt },
                { type: "image_url", image_url: { url: refDataUri } },
                { type: "image_url", image_url: { url: brandDataUri } },
              ],
            },
          ],
        }),
        signal: AbortSignal.timeout(90_000),
      });

      if (!response.ok) {
        const errText = await response.text().catch(() => "");
        errors.push(`${model}: HTTP ${response.status} ${errText.slice(0, 180)}`);
        continue;
      }

      const payload = await response.json();
      const firstImage = extractImageUrlFromOpenRouterPayload(payload);
      if (!firstImage) {
        errors.push(`${model}: returned no image`);
        continue;
      }

      let outputBytes: Buffer;
      let outputMime = firstImage.mimeType || "image/png";

      if (firstImage.dataUrl.startsWith("data:")) {
        const match = firstImage.dataUrl.match(/^data:([^;]+);base64,(.+)$/);
        if (!match) {
          errors.push(`${model}: malformed data URL`);
          continue;
        }
        outputMime = match[1];
        outputBytes = Buffer.from(match[2], "base64");
      } else {
        const imgResp = await fetch(firstImage.dataUrl, {
          signal: AbortSignal.timeout(25_000),
        });
        if (!imgResp.ok) {
          errors.push(`${model}: failed to download image URL (${imgResp.status})`);
          continue;
        }
        outputMime = imgResp.headers.get("content-type") || "image/png";
        outputBytes = Buffer.from(await imgResp.arrayBuffer());
      }

      const meta = await sharp(outputBytes).metadata();
      return {
        bytes: outputBytes,
        mimeType: outputMime,
        width: meta.width ?? 1080,
        height: meta.height ?? 1350,
        modelUsed: model,
        latencyMs: Date.now() - startedAt,
      };
    } catch (err) {
      errors.push(`${model}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  throw new Error(`AI Reference Recreate failed across models: ${errors.join(" | ")}`);
}

/**
 * Convenience wrapper that downloads a reference ad directly from the private
 * `template-references` Supabase bucket and recreates it with a brand's real photo.
 */
export async function recreateFromSupabaseTemplateReference(input: {
  templateReferenceId: string;
  brandPhotoBytes: Uint8Array;
  brandPhotoMimeType?: string;
  brandName: string;
  headline: string;
  subheadline?: string;
  cta?: string;
  badge?: string;
  primaryColor?: string;
  accentColor?: string;
  aspectRatio?: "4:5" | "1:1" | "9:16";
  extraDirection?: string;
  apiKey?: string;
}): Promise<AiReferenceRecreateResult & { referenceStoragePath: string; referenceLabel: string }> {
  const database = createSupabaseAdminClient();
  const { data: ref, error } = await database
    .from("template_references")
    .select("id,source_label,storage_path,mime_type")
    .eq("id", input.templateReferenceId)
    .single();

  if (error || !ref?.storage_path) {
    throw new Error(`Template reference ${input.templateReferenceId} not found.`);
  }

  const { data: refBlob, error: downloadError } = await database.storage
    .from("template-references")
    .download(ref.storage_path);

  if (downloadError || !refBlob) {
    throw new Error(
      `Failed to download reference ad ${ref.storage_path}: ${downloadError?.message ?? "unknown"}`,
    );
  }

  const result = await recreateAdFromReference({
    referenceAdBytes: new Uint8Array(await refBlob.arrayBuffer()),
    referenceAdMimeType: ref.mime_type || "image/jpeg",
    brandPhotoBytes: input.brandPhotoBytes,
    brandPhotoMimeType: input.brandPhotoMimeType,
    brandName: input.brandName,
    headline: input.headline,
    subheadline: input.subheadline,
    cta: input.cta,
    badge: input.badge,
    primaryColor: input.primaryColor,
    accentColor: input.accentColor,
    aspectRatio: input.aspectRatio,
    extraDirection: input.extraDirection,
    apiKey: input.apiKey,
  });

  return {
    ...result,
    referenceStoragePath: ref.storage_path,
    referenceLabel: ref.source_label,
  };
}
