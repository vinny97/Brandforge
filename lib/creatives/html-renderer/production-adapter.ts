import { randomUUID } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import sharp from "sharp";

import { planOrganicFeedPresentations } from "./feed-presentation-planner";
import { analyzeCreativeImage } from "./image-analysis";
import { renderSocialCreative } from "./html-social-renderer";
import { resolveBrandTypography } from "./brand-typography";
import { HTML_SOCIAL_TEMPLATE_CAPABILITIES } from "./template-registry";
import type {
  CreativeProtectedRegion,
  CreativeImageAnalysis,
  CreativePurpose,
  HtmlSocialRasterizer,
  HtmlSocialRenderInput,
  HtmlSocialTemplateId,
} from "./types";

function purposeFor(input: {
  contentGoal: string;
  creativeFormat: string;
}): CreativePurpose {
  if (input.contentGoal === "educate") return "educational";
  if (input.contentGoal === "engage") return "engagement";
  if (input.creativeFormat === "asset_led") return "product";
  return "brand-story";
}

function fitVisualText(value: string | null | undefined, maximum?: number) {
  const normalized = value?.replace(/\s+/g, " ").trim();
  if (!normalized || !maximum || normalized.length <= maximum)
    return normalized;
  const visible = normalized.slice(0, maximum - 1);
  const lastSpace = visible.lastIndexOf(" ");
  const end = lastSpace >= maximum * 0.62 ? lastSpace : visible.length;
  return `${visible.slice(0, end).trim()}…`;
}

function eyebrowFor(purpose: CreativePurpose) {
  if (purpose === "product") return "In focus";
  if (purpose === "educational") return "Worth knowing";
  if (purpose === "brand-story") return "Behind the business";
  return undefined;
}

export type LayeredHtmlRendererErrorCode =
  | "HTML_RENDERER_RUNTIME_UNAVAILABLE"
  | "HTML_RENDERER_QA_FAILED";

export class LayeredHtmlRendererError extends Error {
  readonly code: LayeredHtmlRendererErrorCode;
  readonly internalDetail: string;

  constructor(code: LayeredHtmlRendererErrorCode, attempts: unknown) {
    const internalDetail = `Layered HTML rendering failed every bounded fallback. ${JSON.stringify(attempts)}`;
    super(
      code === "HTML_RENDERER_RUNTIME_UNAVAILABLE"
        ? "The HTML rendering runtime is unavailable."
        : "The HTML creative did not pass render QA.",
    );
    this.name = "LayeredHtmlRendererError";
    this.code = code;
    this.internalDetail = internalDetail;
  }
}

function rendererFailureCode(
  attempts: Array<{ error?: string }>,
): LayeredHtmlRendererErrorCode {
  const errors = attempts
    .map((attempt) => attempt.error ?? "")
    .join(" | ");
  return /(?:browserType\.launch|executable.*(?:doesn.?t exist|not found)|failed to launch|browser.*closed|target.*closed|playwright.*install|chromium.*(?:missing|not found))/i.test(
    errors,
  )
    ? "HTML_RENDERER_RUNTIME_UNAVAILABLE"
    : "HTML_RENDERER_QA_FAILED";
}

export async function renderLayeredHtmlProductionCreative(input: {
  sourceImage?: Buffer;
  headline: string;
  supportingCopy?: string | null;
  contentGoal: string;
  creativeFormat: string;
  brand: {
    name: string;
    primaryColour: string;
    accentColour: string;
    backgroundColour?: string;
    foregroundColour?: string;
    headingFontFamily?: string;
    bodyFontFamily?: string;
    detectedHeadingFont?: string | null;
    detectedBodyFont?: string | null;
    visualStyle?: string | null;
    industry?: string | null;
  };
  protectedRegions?: CreativeProtectedRegion[];
  recentTemplateIds?: HtmlSocialTemplateId[];
  analysis?: CreativeImageAnalysis;
  /** Test seam; production uses the Playwright rasterizer. */
  rasterizer?: HtmlSocialRasterizer;
}) {
  const analysis =
    input.analysis ??
    (input.sourceImage
      ? await analyzeCreativeImage(input.sourceImage)
      : undefined);
  const typography = await resolveBrandTypography({
    headingFont: input.brand.detectedHeadingFont,
    bodyFont: input.brand.detectedBodyFont,
    visualStyle: input.brand.visualStyle,
    industry: input.brand.industry,
  });
  const [plannedPresentation] = planOrganicFeedPresentations({
    slots: [
      {
        purpose: purposeFor(input),
        headline: input.headline,
        body: input.supportingCopy ?? undefined,
        hasHeroImage: Boolean(input.sourceImage),
        analysis,
        protectedRegions: input.protectedRegions,
      },
    ],
    recentTemplateIds: input.recentTemplateIds,
  });
  const presentation = input.sourceImage
    ? plannedPresentation
    : {
        templateId:
          input.creativeFormat === "process"
            ? ("process-notes-01" as const)
            : ("typography-editorial-01" as const),
        reason:
          "No approved relevant image exists; used a deterministic text-led HTML layout.",
        fallbackUsed: true,
      };
  const purpose = purposeFor(input);
  const metadata = input.sourceImage
    ? await sharp(input.sourceImage).metadata()
    : undefined;
  const sourceMimeType = metadata
    ? metadata.format === "png"
      ? "image/png"
      : metadata.format === "webp"
        ? "image/webp"
        : "image/jpeg"
    : null;
  const temporaryDirectory = await mkdtemp(
    path.join(tmpdir(), "brandforge-layered-html-"),
  );
  const outputPath = path.join(temporaryDirectory, `${randomUUID()}.png`);
  try {
    const buildRenderInput = (
      templateId: HtmlSocialTemplateId,
      composition?: HtmlSocialRenderInput["composition"],
    ) => {
      const capabilities = HTML_SOCIAL_TEMPLATE_CAPABILITIES[templateId];
      const visualHeadline = fitVisualText(
        input.headline,
        capabilities.limits.headlineMaxChars,
      );
      const visualBody = fitVisualText(
        input.supportingCopy,
        capabilities.limits.bodyMaxChars,
      );
      const renderInput: HtmlSocialRenderInput = {
        width: 1080,
        height: 1350,
        templateId,
        content:
          templateId === "photo-only-01"
            ? {}
            : {
                eyebrow:
                  templateId === "process-notes-01"
                    ? "How it works"
                    : eyebrowFor(purpose),
                headline: visualHeadline,
                body: visualBody,
                points:
                  templateId === "process-notes-01"
                    ? (input.supportingCopy ?? "")
                        .split(/[.!?\n]+/)
                        .map((value) => value.trim())
                        .filter(Boolean)
                        .slice(0, 3)
                        .map((value) => fitVisualText(value, 96)!)
                    : undefined,
              },
        brand: {
          name: input.brand.name,
          showMark: false,
          primaryColor: input.brand.primaryColour,
          accentColor: input.brand.accentColour,
          backgroundColor: input.brand.backgroundColour,
          textColor: input.brand.foregroundColour,
          headingFontFamily:
            input.brand.headingFontFamily ?? typography.headingFontFamily,
          bodyFontFamily:
            input.brand.bodyFontFamily ?? typography.bodyFontFamily,
          fontFacesCss: typography.fontFacesCss,
        },
        assets: {
          heroImage:
            input.sourceImage && sourceMimeType
              ? `data:${sourceMimeType};base64,${input.sourceImage.toString("base64")}`
              : undefined,
          heroPosition: analysis?.suggestedObjectPosition,
          protectedRegions: input.protectedRegions,
        },
        composition,
      };
      return {
        renderInput,
        visualCopy: {
          headline: visualHeadline ?? null,
          body: visualBody ?? null,
          shortened:
            visualHeadline !== input.headline ||
            visualBody !== (input.supportingCopy ?? undefined),
        },
      };
    };

    const fallbackTemplateIds: HtmlSocialTemplateId[] = input.sourceImage
      ? ["photo-first-context-01", "photo-only-01"]
      : ["typography-editorial-01", "simple-educational-01"];
    const attempts: Array<{
      templateId: HtmlSocialTemplateId;
      success: boolean;
      error?: string;
      qa?: unknown;
    }> = [];
    let selectedTemplateId: HtmlSocialTemplateId | null = null;
    let selectedVisualCopy: ReturnType<typeof buildRenderInput>["visualCopy"] =
      {
        headline: null,
        body: null,
        shortened: false,
      };
    let selectedRender: Awaited<
      ReturnType<typeof renderSocialCreative>
    > | null = null;
    for (const templateId of [
      presentation.templateId,
      ...fallbackTemplateIds,
    ].filter(
      (value, index, values) => values.indexOf(value) === index,
    ) as HtmlSocialTemplateId[]) {
      const candidate = buildRenderInput(
        templateId,
        templateId === presentation.templateId
          ? presentation.composition
          : undefined,
      );
      const render = await renderSocialCreative(
        candidate.renderInput,
        outputPath,
        input.rasterizer,
      );
      attempts.push({
        templateId,
        success: render.success,
        ...(render.error ? { error: render.error } : {}),
        ...(render.qa ? { qa: render.qa } : {}),
      });
      if (!render.success) continue;
      selectedTemplateId = templateId;
      selectedVisualCopy = candidate.visualCopy;
      selectedRender = render;
      break;
    }
    if (!selectedRender || !selectedTemplateId)
      throw new LayeredHtmlRendererError(
        rendererFailureCode(attempts),
        attempts,
      );
    return {
      bytes: await readFile(outputPath),
      mimeType: "image/png" as const,
      width: 1080,
      height: 1350,
      metadata: {
        rendererVersion: "layered-html-v1",
        templateId: selectedTemplateId,
        presentationReason:
          selectedTemplateId === presentation.templateId
            ? presentation.reason
            : `${presentation.reason} The initial layout failed render QA, so BrandForge used ${selectedTemplateId}.`,
        fallbackApplied: presentation.fallbackUsed || attempts.length > 1,
        renderAttempts: attempts,
        imageAnalysis: analysis ?? null,
        typography: typography.provenance,
        visualCopy: selectedVisualCopy,
        qa: selectedRender.qa,
      },
    };
  } finally {
    await rm(temporaryDirectory, { recursive: true, force: true });
  }
}
