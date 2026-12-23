import "server-only";

import { z } from "zod";
import { getServerEnvironment } from "@/lib/config/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  storedLayeredRenderSchemaV1,
  type StoredLayeredRenderSchemaV1,
} from "@/lib/templates/stored-layered-templates";

export type VisionBlueprintExtraction = {
  templateKey: string;
  name: string;
  family: string;
  description: string;
  recommendedMode: "EDITABLE_JSON" | "AI_RECREATE";
  modeRationale: string;
  qualityScore: number;
  reusabilityScore: number;
  supportedPillars: string[];
  sampleCopy: {
    badge?: string;
    headline: string;
    supportingText?: string;
    cta?: string;
  };
  renderSchema: StoredLayeredRenderSchemaV1;
};

const rawVisionResponseSchema = z.object({
  templateKey: z.string().min(2).max(80).optional(),
  name: z.string().min(2).max(100),
  family: z.string().min(2).max(60).default("editorial-hero"),
  description: z.string().min(5).max(320),
  recommendedMode: z
    .enum(["EDITABLE_JSON", "AI_RECREATE"])
    .default("EDITABLE_JSON"),
  modeRationale: z.string().max(240).default(""),
  qualityScore: z.number().min(0).max(100).default(78),
  reusabilityScore: z.number().min(0).max(100).default(80),
  supportedPillars: z.array(z.string()).default(["PRODUCT", "STORY"]),
  variant: z.enum(["WARM", "NIGHT", "TRANSPARENT_PRODUCT"]).default("WARM"),
  safeMarginRatio: z.number().min(0.03).max(0.12).default(0.05),
  sampleCopy: z
    .object({
      badge: z.string().max(48).optional(),
      headline: z.string().min(2).max(120),
      supportingText: z.string().max(180).optional(),
      cta: z.string().max(40).optional(),
    })
    .optional(),
  layers: z.array(z.record(z.string(), z.unknown())).min(2).max(24),
});

const COLOUR_TOKENS = new Set([
  "brand.primary",
  "brand.accent",
  "brand.background",
  "brand.foreground",
  "fixed.white",
] as const);

type ColourToken =
  | "brand.primary"
  | "brand.accent"
  | "brand.background"
  | "brand.foreground"
  | "fixed.white";

function clamp(value: number, min: number, max: number, fallback: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

function sanitizeSlug(input: string, fallbackPrefix = "ref-blueprint"): string {
  const cleaned = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 56);
  return cleaned.length >= 3 ? cleaned : `${fallbackPrefix}-${Date.now().toString(36)}`;
}

function sanitizeElementKey(raw: unknown, fallback: string, used: Set<string>): string {
  const base =
    typeof raw === "string"
      ? raw.replace(/[^a-zA-Z0-9]/g, "")
      : fallback.replace(/[^a-zA-Z0-9]/g, "");
  let key = base.length >= 2 && /^[a-zA-Z]/.test(base)
    ? `${base[0].toLowerCase()}${base.slice(1, 56)}`
    : fallback;
  let suffix = 2;
  while (used.has(key)) {
    key = `${key.slice(0, 52)}${suffix}`;
    suffix += 1;
  }
  used.add(key);
  return key;
}

function sanitizeColourToken(raw: unknown, fallback: ColourToken): ColourToken {
  if (typeof raw === "string" && COLOUR_TOKENS.has(raw as ColourToken)) {
    return raw as ColourToken;
  }
  return fallback;
}

function sanitizeRect(raw: unknown, fallback: { x: number; y: number; width: number; height: number }) {
  const obj = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const x = clamp(Number(obj.x), 0, 0.94, fallback.x);
  const y = clamp(Number(obj.y), 0, 0.94, fallback.y);
  const maxWidth = Math.max(0.05, 1 - x);
  const maxHeight = Math.max(0.03, 1 - y);
  const width = clamp(Number(obj.width), 0.05, maxWidth, Math.min(fallback.width, maxWidth));
  const height = clamp(Number(obj.height), 0.03, maxHeight, Math.min(fallback.height, maxHeight));
  return {
    x: Number(x.toFixed(4)),
    y: Number(y.toFixed(4)),
    width: Number(width.toFixed(4)),
    height: Number(height.toFixed(4)),
  };
}

/**
 * Sanitizes raw LLM layer output into a strictly Zod-validated
 * StoredLayeredRenderSchemaV1 so it always renders cleanly in Sharp
 * and opens cleanly in BrandForge's Fabric.js Creative Editor.
 */
export function normalizeVisionLayersToSchema(input: {
  variant: "WARM" | "NIGHT" | "TRANSPARENT_PRODUCT";
  safeMarginRatio: number;
  rawLayers: Array<Record<string, unknown>>;
}): StoredLayeredRenderSchemaV1 {
  const usedKeys = new Set<string>();
  const normalizedLayers: StoredLayeredRenderSchemaV1["layers"] = [];

  for (let index = 0; index < input.rawLayers.length && normalizedLayers.length < 22; index += 1) {
    const raw = input.rawLayers[index];
    const kind = String(raw.kind ?? "").toUpperCase();

    if (kind === "SHAPE") {
      const semanticRole = (["BACKGROUND", "SHAPE", "DECORATION"].includes(
        String(raw.semanticRole ?? ""),
      )
        ? String(raw.semanticRole)
        : index === 0
          ? "BACKGROUND"
          : "SHAPE") as "BACKGROUND" | "SHAPE" | "DECORATION";
      const shapeType = (["RECTANGLE", "ELLIPSE", "LINE"].includes(
        String(raw.shapeType ?? ""),
      )
        ? String(raw.shapeType)
        : "RECTANGLE") as "RECTANGLE" | "ELLIPSE" | "LINE";

      normalizedLayers.push({
        kind: "SHAPE",
        elementKey: sanitizeElementKey(raw.elementKey, `shapeLayer${index + 1}`, usedKeys),
        name: typeof raw.name === "string" && raw.name.trim() ? raw.name.trim().slice(0, 80) : `Shape ${index + 1}`,
        semanticRole,
        rect: sanitizeRect(raw.rect, { x: 0, y: 0, width: 1, height: 1 }),
        shapeType,
        fillColourToken: raw.fillColourToken
          ? sanitizeColourToken(raw.fillColourToken, "brand.background")
          : shapeType === "LINE"
            ? undefined
            : "brand.background",
        strokeColourToken: raw.strokeColourToken
          ? sanitizeColourToken(raw.strokeColourToken, "brand.accent")
          : shapeType === "LINE"
            ? "brand.accent"
            : undefined,
        strokeWidth: clamp(Number(raw.strokeWidth ?? 0), 0, 40, 0),
        opacity: clamp(Number(raw.opacity ?? 1), 0.05, 1, 1),
        cornerRadius: clamp(Number(raw.cornerRadius ?? 0), 0, 200, 0),
        editable: Boolean(raw.editable ?? semanticRole !== "BACKGROUND"),
      });
      continue;
    }

    if (kind === "IMAGE") {
      const slot = raw.slot === "logo" ? "logo" : "primaryPhoto";
      const semanticRole = (["IMAGE", "PRODUCT_IMAGE", "LOGO"].includes(
        String(raw.semanticRole ?? ""),
      )
        ? String(raw.semanticRole)
        : slot === "logo"
          ? "LOGO"
          : "PRODUCT_IMAGE") as "IMAGE" | "PRODUCT_IMAGE" | "LOGO";
      const fit = raw.fit === "CONTAIN" ? "CONTAIN" : "COVER";
      const clipShape = (["RECTANGLE", "ROUNDED_RECTANGLE", "ELLIPSE"].includes(
        String(raw.clipShape ?? ""),
      )
        ? String(raw.clipShape)
        : "ROUNDED_RECTANGLE") as "RECTANGLE" | "ROUNDED_RECTANGLE" | "ELLIPSE";

      normalizedLayers.push({
        kind: "IMAGE",
        elementKey: sanitizeElementKey(
          raw.elementKey,
          slot === "logo" ? "brandLogo" : "heroPhoto",
          usedKeys,
        ),
        name:
          typeof raw.name === "string" && raw.name.trim()
            ? raw.name.trim().slice(0, 80)
            : slot === "logo"
              ? "Brand logo"
              : "Product photo",
        semanticRole,
        slot,
        rect: sanitizeRect(
          raw.rect,
          slot === "logo"
            ? { x: 0.72, y: 0.05, width: 0.2, height: 0.06 }
            : { x: 0.08, y: 0.28, width: 0.84, height: 0.5 },
        ),
        fit,
        clipShape,
        opacity: clamp(Number(raw.opacity ?? 1), 0.1, 1, 1),
        required: slot === "primaryPhoto" ? true : Boolean(raw.required ?? false),
      });
      continue;
    }

    if (kind === "TEXT") {
      const slot = (["headline", "supportingText", "cta", "badge", "brandName"].includes(
        String(raw.slot ?? ""),
      )
        ? String(raw.slot)
        : "headline") as "headline" | "supportingText" | "cta" | "badge" | "brandName";
      const semanticRoleMap: Record<typeof slot, "HEADLINE" | "BODY_TEXT" | "CTA" | "BADGE" | "LOGO"> = {
        headline: "HEADLINE",
        supportingText: "BODY_TEXT",
        cta: "CTA",
        badge: "BADGE",
        brandName: "LOGO",
      };
      const semanticRole = (["HEADLINE", "BODY_TEXT", "CTA", "BADGE", "LOGO"].includes(
        String(raw.semanticRole ?? ""),
      )
        ? String(raw.semanticRole)
        : semanticRoleMap[slot]) as "HEADLINE" | "BODY_TEXT" | "CTA" | "BADGE" | "LOGO";

      const fontSizeRatio = clamp(
        Number(raw.fontSizeRatio ?? (slot === "headline" ? 0.056 : slot === "supportingText" ? 0.03 : 0.022)),
        0.015,
        0.09,
        0.042,
      );
      const safeMinCap = slot === "headline" ? 0.02 : 0.012;
      const minFontSizeRatio = clamp(
        Math.min(Number(raw.minFontSizeRatio ?? fontSizeRatio * 0.5), safeMinCap),
        0.012,
        Math.min(0.08, fontSizeRatio),
        Math.min(0.08, safeMinCap),
      );
      const alignment = (["LEFT", "CENTER", "RIGHT"].includes(String(raw.alignment ?? ""))
        ? String(raw.alignment)
        : "LEFT") as "LEFT" | "CENTER" | "RIGHT";
      const verticalAlignment = (["TOP", "CENTER", "BOTTOM"].includes(
        String(raw.verticalAlignment ?? ""),
      )
        ? String(raw.verticalAlignment)
        : slot === "cta" || slot === "badge"
          ? "CENTER"
          : "TOP") as "TOP" | "CENTER" | "BOTTOM";

      const safeMargin = clamp(input.safeMarginRatio, 0.03, 0.12, 0.05);
      const baseRect = sanitizeRect(raw.rect, { x: 0.08, y: 0.1, width: 0.84, height: 0.16 });
      const minHeight = slot === "headline" ? 0.14 : slot === "supportingText" ? 0.1 : 0.055;
      const minWidth = slot === "headline" || slot === "supportingText" ? 0.56 : 0.36;
      const maxSpan = 1 - safeMargin * 2;
      const finalWidth = Math.min(maxSpan, Math.max(baseRect.width, minWidth));
      const finalHeight = Math.min(maxSpan, Math.max(baseRect.height, minHeight));
      const finalX = clamp(baseRect.x, safeMargin, 1 - safeMargin - finalWidth, safeMargin);
      const finalY = clamp(baseRect.y, safeMargin, 1 - safeMargin - finalHeight, safeMargin);

      normalizedLayers.push({
        kind: "TEXT",
        elementKey: sanitizeElementKey(raw.elementKey, `${slot}Text`, usedKeys),
        name:
          typeof raw.name === "string" && raw.name.trim()
            ? raw.name.trim().slice(0, 80)
            : slot,
        semanticRole,
        slot,
        rect: {
          x: Number(finalX.toFixed(4)),
          y: Number(finalY.toFixed(4)),
          width: Number(finalWidth.toFixed(4)),
          height: Number(finalHeight.toFixed(4)),
        },
        fontSizeRatio: Number(fontSizeRatio.toFixed(4)),
        minFontSizeRatio: Number(minFontSizeRatio.toFixed(4)),
        weight: Number(raw.weight) === 400 ? 400 : 700,
        lineHeight: Number(clamp(Number(raw.lineHeight ?? 1.15), 1, 2, 1.15).toFixed(2)),
        letterSpacing: Number(clamp(Number(raw.letterSpacing ?? 0), -4, 12, 0).toFixed(2)),
        alignment,
        verticalAlignment,
        maximumLines: Math.max(
          slot === "headline" || slot === "supportingText" ? 3 : slot === "badge" ? 2 : 1,
          Math.round(clamp(Number(raw.maximumLines ?? (slot === "headline" ? 3 : 2)), 1, 6, 2)),
        ),
        colourToken: sanitizeColourToken(raw.colourToken, "brand.foreground"),
        backgroundColourToken: raw.backgroundColourToken
          ? sanitizeColourToken(raw.backgroundColourToken, "brand.primary")
          : undefined,
        required: slot === "headline" ? true : Boolean(raw.required ?? false),
        hideable: slot === "headline" ? false : Boolean(raw.hideable ?? true),
        defaultText:
          typeof raw.defaultText === "string" && raw.defaultText.trim()
            ? raw.defaultText.trim().slice(0, 160)
            : undefined,
      });
    }
  }

  // Ensure a canvas background with exact elementKey "canvasBackground" exists first
  const existingBgIndex = normalizedLayers.findIndex(
    (l) => l.kind === "SHAPE" && l.semanticRole === "BACKGROUND",
  );
  if (existingBgIndex >= 0) {
    const bgLayer = normalizedLayers[existingBgIndex];
    if (bgLayer.kind === "SHAPE") {
      bgLayer.elementKey = "canvasBackground";
      bgLayer.rect = { x: 0, y: 0, width: 1, height: 1 };
    }
    if (existingBgIndex > 0) {
      normalizedLayers.splice(existingBgIndex, 1);
      normalizedLayers.unshift(bgLayer);
    }
  } else {
    normalizedLayers.unshift({
      kind: "SHAPE",
      elementKey: "canvasBackground",
      name: "Canvas background",
      semanticRole: "BACKGROUND",
      rect: { x: 0, y: 0, width: 1, height: 1 },
      shapeType: "RECTANGLE",
      fillColourToken: "brand.background",
      strokeWidth: 0,
      opacity: 1,
      cornerRadius: 0,
      editable: false,
    });
  }

  // Ensure at least one primaryPhoto IMAGE slot exists
  if (!normalizedLayers.some((l) => l.kind === "IMAGE" && l.slot === "primaryPhoto")) {
    normalizedLayers.splice(1, 0, {
      kind: "IMAGE",
      elementKey: sanitizeElementKey("heroPhoto", "primaryPhotoLayer", usedKeys),
      name: "Primary photo",
      semanticRole: "PRODUCT_IMAGE",
      slot: "primaryPhoto",
      rect: { x: 0.08, y: 0.28, width: 0.84, height: 0.46 },
      fit: "COVER",
      clipShape: "ROUNDED_RECTANGLE",
      opacity: 1,
      required: true,
    });
  }

  // Ensure at least one headline TEXT slot exists
  if (!normalizedLayers.some((l) => l.kind === "TEXT" && l.slot === "headline")) {
    normalizedLayers.push({
      kind: "TEXT",
      elementKey: sanitizeElementKey("headlineText", "mainHeadline", usedKeys),
      name: "Headline",
      semanticRole: "HEADLINE",
      slot: "headline",
      rect: { x: 0.08, y: 0.08, width: 0.84, height: 0.16 },
      fontSizeRatio: 0.062,
      minFontSizeRatio: 0.04,
      weight: 700,
      lineHeight: 1.1,
      letterSpacing: -0.5,
      alignment: "LEFT",
      verticalAlignment: "TOP",
      maximumLines: 3,
      colourToken: "brand.foreground",
      required: true,
      hideable: false,
    });
  }

  return storedLayeredRenderSchemaV1.parse({
    schemaVersion: 1,
    rendererKey: "stored_layered",
    variant: input.variant,
    safeMarginRatio: clamp(input.safeMarginRatio, 0.03, 0.12, 0.05),
    layers: normalizedLayers,
  });
}

function buildVisionPrompt(): string {
  return `You are a senior social ad art director reverse-engineering a reference ad image into a clean, editable BrandForge JSON layer blueprint.

Inspect the ad image carefully and extract its EXACT layout geometry using normalized coordinates (0.0 to 1.0 for x, y, width, height) so a business owner can open it in our drag-and-drop canvas editor and move every piece around.

CRITICAL DESIGN RULES:
1. Do NOT default to a generic dark box over a full-bleed photo unless the reference ad actually uses a full-bleed photo with a dark scrim!
2. Faithfully capture the reference ad's real structure:
   - Split top/bottom or left/right layouts (e.g. clean paper/brand background on one half, framed product photo on the other half)
   - Framed editorial cards, accent strips, badge pills, CTA pill buttons, decorative divider lines
   - Exact text alignment (LEFT, CENTER, RIGHT) and font hierarchy (headline vs supporting copy vs badge vs CTA)
3. Colour tokens MUST be chosen from ONLY these 5 values:
   - "brand.background" (main canvas background)
   - "brand.foreground" (high-contrast text on background)
   - "brand.primary" (bold primary brand colour for CTA buttons, accent panels, or bold headlines)
   - "brand.accent" (secondary highlight for badges, lines, or subtle cards)
   - "fixed.white" (pure white for text on dark/primary backgrounds or clean photo frames)
4. Layer kinds (in bottom-to-top z-order, 5 to 11 layers total):
   - SHAPE: { kind: "SHAPE", elementKey, name, semanticRole: "BACKGROUND"|"SHAPE"|"DECORATION", rect: {x,y,width,height}, shapeType: "RECTANGLE"|"ELLIPSE"|"LINE", fillColourToken?, strokeColourToken?, strokeWidth, opacity, cornerRadius, editable }
   - IMAGE: { kind: "IMAGE", elementKey, name, semanticRole: "PRODUCT_IMAGE"|"IMAGE"|"LOGO", slot: "primaryPhoto"|"logo", rect: {x,y,width,height}, fit: "COVER"|"CONTAIN", clipShape: "RECTANGLE"|"ROUNDED_RECTANGLE"|"ELLIPSE", opacity: 1, required }
   - TEXT: { kind: "TEXT", elementKey, name, semanticRole: "HEADLINE"|"BODY_TEXT"|"CTA"|"BADGE"|"LOGO", slot: "headline"|"supportingText"|"cta"|"badge"|"brandName", rect: {x,y,width,height}, fontSizeRatio (0.015-0.12), minFontSizeRatio (0.012-0.08), weight (400 or 700), lineHeight (1.0-1.6), letterSpacing (-2 to 4), alignment: "LEFT"|"CENTER"|"RIGHT", verticalAlignment: "TOP"|"CENTER"|"BOTTOM", maximumLines (1-4), colourToken, backgroundColourToken?, required, hideable, defaultText? }
5. Make sure NO two text boxes overlap each other, and every text box has generous width/height so text never clips.
6. Set recommendedMode to "EDITABLE_JSON" if this ad works great as a clean modular layout, or "AI_RECREATE" if it relies heavily on complex 3D photography/special effects.

Return ONLY valid JSON matching this exact structure (no markdown fences):
{
  "templateKey": "kebab-case-unique-name",
  "name": "Human-Friendly Template Name",
  "family": "product-showcase" | "promo-offer" | "social-proof" | "editorial-hero" | "comparison" | "before-after" | "minimal-gallery",
  "description": "1-sentence description of the layout composition and best use case.",
  "recommendedMode": "EDITABLE_JSON" | "AI_RECREATE",
  "modeRationale": "Short 1-sentence explanation.",
  "qualityScore": 0-100,
  "reusabilityScore": 0-100,
  "supportedPillars": ["PRODUCT", "OFFER", "STORY", "PROOF"],
  "variant": "WARM" | "NIGHT" | "TRANSPARENT_PRODUCT",
  "safeMarginRatio": 0.05,
  "sampleCopy": {
    "badge": "Optional short eyebrow or offer pill",
    "headline": "Short punchy sample headline matching this layout's length",
    "supportingText": "Optional 1-sentence supporting line",
    "cta": "Short 2-3 word CTA"
  },
  "layers": [...]
}`;
}

function stripJsonFences(text: string): string {
  const trimmed = text.trim();
  const fenceMatch = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenceMatch ? fenceMatch[1].trim() : trimmed;
}

async function callGeminiVision(input: {
  apiKey: string;
  model: string;
  prompt: string;
  base64Image: string;
  mimeType: string;
}): Promise<string> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(input.model)}:generateContent?key=${encodeURIComponent(input.apiKey)}`;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [
        {
          role: "user",
          parts: [
            { text: input.prompt },
            {
              inlineData: {
                mimeType: input.mimeType,
                data: input.base64Image,
              },
            },
          ],
        },
      ],
      generationConfig: {
        temperature: 0.2,
        responseMimeType: "application/json",
      },
    }),
    signal: AbortSignal.timeout(45_000),
  });
  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    throw new Error(`Gemini Vision HTTP ${response.status}: ${errText.slice(0, 220)}`);
  }
  const payload = (await response.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const rawText = payload.candidates?.[0]?.content?.parts
    ?.map((part) => part.text ?? "")
    .join("")
    .trim();
  if (!rawText) throw new Error("Gemini Vision returned empty content.");
  return rawText;
}

async function callOpenAiCompatibleVision(input: {
  endpoint: string;
  apiKey: string;
  model: string;
  prompt: string;
  base64Image: string;
  mimeType: string;
}): Promise<string> {
  const response = await fetch(input.endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${input.apiKey}`,
    },
    body: JSON.stringify({
      model: input.model,
      temperature: 0.2,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: input.prompt },
            {
              type: "image_url",
              image_url: {
                url: `data:${input.mimeType};base64,${input.base64Image}`,
              },
            },
          ],
        },
      ],
    }),
    signal: AbortSignal.timeout(45_000),
  });
  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    throw new Error(`Vision API HTTP ${response.status}: ${errText.slice(0, 220)}`);
  }
  const payload = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const rawText = payload.choices?.[0]?.message?.content?.trim();
  if (!rawText) throw new Error("Vision API returned empty content.");
  return rawText;
}

/**
 * Converts an ad reference image into a validated BrandForge JSON blueprint
 * using Gemini Vision, with automatic OpenAI / OpenRouter Vision fallback.
 */
export async function convertImageToBlueprint(input: {
  imageBytes: Uint8Array;
  mimeType: string;
  referenceId?: string;
  apiKey?: string;
  model?: string;
}): Promise<VisionBlueprintExtraction> {
  const env = getServerEnvironment();
  const prompt = buildVisionPrompt();
  const mimeType = input.mimeType || "image/jpeg";
  const base64Image = Buffer.from(input.imageBytes).toString("base64");

  const errors: string[] = [];
  let rawText: string | null = null;

  const geminiKey = input.apiKey?.trim() || env.GEMINI_API_KEY?.trim();
  if (geminiKey && !rawText) {
    try {
      rawText = await callGeminiVision({
        apiKey: geminiKey,
        model: input.model?.trim() || "gemini-2.5-flash",
        prompt,
        base64Image,
        mimeType,
      });
    } catch (err) {
      errors.push(err instanceof Error ? err.message : String(err));
    }
  }

  const openaiKey = env.OPENAI_API_KEY?.trim();
  if (openaiKey && !rawText) {
    try {
      rawText = await callOpenAiCompatibleVision({
        endpoint: "https://api.openai.com/v1/chat/completions",
        apiKey: openaiKey,
        model: "gpt-4o-mini",
        prompt,
        base64Image,
        mimeType,
      });
    } catch (err) {
      errors.push(err instanceof Error ? err.message : String(err));
    }
  }

  const openrouterKey = env.OPENROUTER_API_KEY?.trim();
  if (openrouterKey && !rawText) {
    const openRouterModels = [
      "openai/gpt-4o-mini",
      "google/gemini-2.0-flash-001",
    ];
    for (const orModel of openRouterModels) {
      if (rawText) break;
      try {
        rawText = await callOpenAiCompatibleVision({
          endpoint: "https://openrouter.ai/api/v1/chat/completions",
          apiKey: openrouterKey,
          model: orModel,
          prompt,
          base64Image,
          mimeType,
        });
      } catch (err) {
        errors.push(`${orModel}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
  }

  if (!rawText) {
    throw new Error(
      errors.length
        ? `Vision blueprint extraction failed across providers: ${errors.join(" | ")}`
        : "No Vision API key configured (GEMINI_API_KEY, OPENAI_API_KEY, or OPENROUTER_API_KEY).",
    );
  }

  const parsedJson = JSON.parse(stripJsonFences(rawText));
  const raw = rawVisionResponseSchema.parse(parsedJson);

  const renderSchema = normalizeVisionLayersToSchema({
    variant: raw.variant,
    safeMarginRatio: raw.safeMarginRatio,
    rawLayers: raw.layers,
  });

  const suffix = input.referenceId ? `-${input.referenceId.slice(0, 6)}` : "";
  const templateKey = sanitizeSlug(
    `${raw.templateKey || raw.name}${suffix}`,
    "vision-blueprint",
  );

  return {
    templateKey,
    name: raw.name.trim(),
    family: sanitizeSlug(raw.family, "editorial-hero"),
    description: raw.description.trim(),
    recommendedMode: raw.recommendedMode,
    modeRationale: raw.modeRationale.trim(),
    qualityScore: Math.round(raw.qualityScore),
    reusabilityScore: Math.round(raw.reusabilityScore),
    supportedPillars: raw.supportedPillars.length
      ? raw.supportedPillars.slice(0, 4)
      : ["PRODUCT", "STORY"],
    sampleCopy: {
      badge: raw.sampleCopy?.badge?.trim() || undefined,
      headline: raw.sampleCopy?.headline?.trim() || "Crafted for everyday impact",
      supportingText: raw.sampleCopy?.supportingText?.trim() || undefined,
      cta: raw.sampleCopy?.cta?.trim() || "Learn more",
    },
    renderSchema,
  };
}

/**
 * Downloads a reference ad from the private `template-references` Supabase bucket
 * and converts it into a validated BrandForge JSON blueprint.
 */
export async function convertTemplateReferenceToBlueprint(input: {
  templateReferenceId: string;
  apiKey?: string;
}): Promise<{
  reference: {
    id: string;
    sourceLabel: string;
    storagePath: string;
    thumbnailPath: string | null;
    mimeType: string;
  };
  extraction: VisionBlueprintExtraction;
}> {
  const database = createSupabaseAdminClient();
  const { data: ref, error } = await database
    .from("template_references")
    .select("id,source_label,storage_path,thumbnail_path,mime_type")
    .eq("id", input.templateReferenceId)
    .single();

  if (error || !ref?.storage_path) {
    throw new Error(
      `Template reference ${input.templateReferenceId} not found in Supabase.`,
    );
  }

  const { data: fileBlob, error: downloadError } = await database.storage
    .from("template-references")
    .download(ref.storage_path);

  if (downloadError || !fileBlob) {
    throw new Error(
      `Failed to download ${ref.storage_path} from template-references bucket: ${downloadError?.message ?? "unknown error"}`,
    );
  }

  const imageBytes = new Uint8Array(await fileBlob.arrayBuffer());
  const extraction = await convertImageToBlueprint({
    imageBytes,
    mimeType: ref.mime_type || "image/jpeg",
    referenceId: ref.id,
    apiKey: input.apiKey,
  });

  return {
    reference: {
      id: ref.id,
      sourceLabel: ref.source_label,
      storagePath: ref.storage_path,
      thumbnailPath: ref.thumbnail_path,
      mimeType: ref.mime_type || "image/jpeg",
    },
    extraction,
  };
}

/**
 * Persists a validated Vision-extracted JSON blueprint into `public.templates`
 * so it immediately works in Sharp rendering and the Fabric.js Creative Editor,
 * and marks the source `public.template_references` row as CONVERTED.
 */
export async function saveConvertedBlueprintToSupabase(input: {
  extraction: VisionBlueprintExtraction;
  templateReferenceId?: string;
  status?: "APPROVED" | "DRAFT";
}): Promise<{ templateId: string; templateKey: string }> {
  const database = createSupabaseAdminClient();
  const { extraction } = input;
  const slots = [
    { slotKey: "primaryPhoto", slotType: "IMAGE", required: true },
    { slotKey: "logo", slotType: "LOGO", required: false },
    { slotKey: "badge", slotType: "BADGE", required: false },
    { slotKey: "headline", slotType: "TEXT", required: true },
    { slotKey: "supportingText", slotType: "TEXT", required: false },
    { slotKey: "cta", slotType: "CALLOUT", required: false },
  ];

  const { data: saved, error } = await database
    .from("templates")
    .upsert(
      {
        template_key: extraction.templateKey,
        name: extraction.name,
        family: extraction.family,
        version: 1,
        status: input.status ?? "APPROVED",
        description: extraction.description,
        supported_business_models: ["ECOMMERCE", "LOCAL_SERVICE", "HOSPITALITY", "B2B_SERVICE"],
        supported_industries: ["ALL"],
        supported_characteristics: ["VISUAL_FIRST"],
        supported_channels: ["INSTAGRAM", "FACEBOOK", "LINKEDIN"],
        supported_formats: ["INSTAGRAM_PORTRAIT", "INSTAGRAM_SQUARE", "INSTAGRAM_STORY"],
        supported_pillars: extraction.supportedPillars,
        supported_funnel_stages: ["AWARENESS", "CONSIDERATION", "CONVERSION"],
        layout_engine: "SHARP_SVG",
        renderer_key: "stored_layered",
        risk_level: "LOW",
        autopilot_eligible: extraction.recommendedMode === "EDITABLE_JSON",
        requires_evidence: false,
        requires_permissions: false,
        supports_brand_colors: true,
        supports_logo: true,
        supports_disclaimer: false,
        min_assets: 1,
        max_assets: 1,
        copy_schema: {
          headlineMaxChars: 72,
          supportingMaxChars: 140,
          ctaMaxChars: 24,
          sampleCopy: extraction.sampleCopy,
        },
        slot_schema: { slots },
        render_schema: extraction.renderSchema,
        qualification_schema: {
          source: "vision_blueprint_converter",
          templateReferenceId: input.templateReferenceId ?? null,
          recommendedMode: extraction.recommendedMode,
          modeRationale: extraction.modeRationale,
        },
        updated_at: new Date().toISOString(),
      },
      { onConflict: "template_key,version" },
    )
    .select("id,template_key")
    .single();

  if (error || !saved) {
    throw new Error(`Failed to save converted blueprint to public.templates: ${error?.message ?? "unknown"}`);
  }

  if (input.templateReferenceId) {
    await database
      .from("template_references")
      .update({
        status: "CONVERTED",
        reference_family: extraction.family,
        layout_type: extraction.recommendedMode,
        quality_score: extraction.qualityScore,
        reusability_score: extraction.reusabilityScore,
        analysis: {
          converted_template_id: saved.id,
          converted_template_key: saved.template_key,
          recommended_mode: extraction.recommendedMode,
          mode_rationale: extraction.modeRationale,
          layer_count: extraction.renderSchema.layers.length,
        },
        updated_at: new Date().toISOString(),
      })
      .eq("id", input.templateReferenceId);
  }

  return {
    templateId: saved.id,
    templateKey: saved.template_key,
  };
}
