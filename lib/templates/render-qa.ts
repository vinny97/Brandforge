import "server-only";

import sharp, { type Metadata } from "sharp";

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { outputDimensions } from "@/lib/domain/types";
import type { AssetPolicyRecord } from "@/lib/assets/asset-policy";

import type {
  TemplateBrandTokens,
  TemplateRenderMetadata,
  TemplateRenderV2Result,
} from "./sharp-svg-renderer-v2";
import type { CreativeTemplateDefinition } from "./contract";

export const TEMPLATE_RENDER_QA_CODES = [
  "DECODE_FAILED",
  "INVALID_DIMENSIONS",
  "INVALID_MIME_TYPE",
  "TEXT_OVERFLOW",
  "INSUFFICIENT_CONTRAST",
  "ASSET_CROSS_TENANT",
  "ASSET_NOT_APPROVED",
  "ASSET_DO_NOT_USE",
  "ASSET_NEEDS_REVIEW",
  "ASSET_UNSUITABLE",
  "FONT_NOT_ALLOWED",
  "MISSING_REQUIRED_LOGO",
  "INVALID_LOGO",
] as const;
export type TemplateRenderQaCode = (typeof TEMPLATE_RENDER_QA_CODES)[number];

export type TemplateRenderQaIssue = {
  code: TemplateRenderQaCode;
  severity: "error" | "warning";
  message: string;
};

export type TemplateRenderQaResult = {
  passed: boolean;
  score: number;
  issues: TemplateRenderQaIssue[];
  renderMetadata: TemplateRenderMetadata;
};

export class TemplateRenderQaError extends Error {
  readonly result: TemplateRenderQaResult;

  constructor(result: TemplateRenderQaResult) {
    super(templateRenderQaUserMessage(result));
    this.name = "TemplateRenderQaError";
    this.result = result;
  }
}

export type TemplateRenderQaInput = {
  rendered: TemplateRenderV2Result;
  template: CreativeTemplateDefinition;
  brand: TemplateBrandTokens;
  workspaceId: string;
  brandId: string;
  sourceAssets?: AssetPolicyRecord[];
  allowedFonts?: string[];
};

function parseHexColour(value: string) {
  const hex = value.trim().replace(/^#/, "");
  if (!/^[0-9a-f]{3}([0-9a-f]{3})?$/i.test(hex)) return null;
  const normalized =
    hex.length === 3
      ? hex
          .split("")
          .map((part) => `${part}${part}`)
          .join("")
      : hex;
  return [0, 2, 4].map((index) =>
    Number.parseInt(normalized.slice(index, index + 2), 16),
  );
}

function contrastRatio(first: string, second: string) {
  const a = parseHexColour(first);
  const b = parseHexColour(second);
  if (!a || !b) return 0;
  const luminance = (rgb: number[]) => {
    const [red, green, blue] = rgb.map((channel) => {
      const value = channel / 255;
      return value <= 0.03928
        ? value / 12.92
        : ((value + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  };
  const [light, dark] = [luminance(a), luminance(b)].sort(
    (left, right) => right - left,
  );
  return (light + 0.05) / (dark + 0.05);
}

function validateAssets(input: TemplateRenderQaInput): TemplateRenderQaIssue[] {
  const issues: TemplateRenderQaIssue[] = [];
  for (const asset of input.sourceAssets ?? []) {
    if (
      asset.workspace_id !== input.workspaceId ||
      asset.brand_id !== input.brandId
    )
      issues.push({
        code: "ASSET_CROSS_TENANT",
        severity: "error",
        message: "A rendered asset is outside the selected brand.",
      });
    if (asset.do_not_use)
      issues.push({
        code: "ASSET_DO_NOT_USE",
        severity: "error",
        message: "A do-not-use asset reached the renderer.",
      });
    if (asset.approval_status !== "APPROVED")
      issues.push({
        code: "ASSET_NOT_APPROVED",
        severity: "error",
        message: "A non-approved asset reached the renderer.",
      });
    if (asset.eligibility_status === "NEEDS_REVIEW")
      issues.push({
        code: "ASSET_NEEDS_REVIEW",
        severity: "error",
        message: "A review-only asset reached the renderer.",
      });
    else if (asset.eligibility_status !== "READY_TO_USE")
      issues.push({
        code: "ASSET_UNSUITABLE",
        severity: "error",
        message: "An ineligible asset reached the renderer.",
      });
  }
  return issues;
}

function validateFonts(input: TemplateRenderQaInput): TemplateRenderQaIssue[] {
  const allowed = new Set(
    (input.allowedFonts ?? ["Arial", "Helvetica", "sans-serif"]).map((font) =>
      font.toLowerCase(),
    ),
  );
  const fonts = [
    input.brand.headingFont ?? "Arial",
    input.brand.bodyFont ?? "Arial",
  ];
  return fonts
    .filter((font) => !allowed.has(font.toLowerCase()))
    .map((font) => ({
      code: "FONT_NOT_ALLOWED" as const,
      severity: "error" as const,
      message: `Font ${font} is not approved for deterministic server rendering.`,
    }));
}

export function templateRenderQaUserMessage(result: TemplateRenderQaResult) {
  const codes = new Set(result.issues.map((issue) => issue.code));
  if (codes.has("ASSET_NEEDS_REVIEW"))
    return "A selected brand image needs review before it can be used. Retry the visual and BrandForge will use a text-led design instead.";
  if (codes.has("ASSET_UNSUITABLE") || codes.has("ASSET_NOT_APPROVED"))
    return "A selected brand image cannot be used for this design. Review your brand assets, then retry the visual.";
  if (codes.has("ASSET_DO_NOT_USE"))
    return "A brand image marked do not use was selected. Review your brand assets, then retry the visual.";
  if (codes.has("INSUFFICIENT_CONTRAST"))
    return "Your brand colours need more contrast for this design. Update your brand colours, then retry the visual.";
  if (codes.has("TEXT_OVERFLOW"))
    return "The message did not fit this design. Try a shorter offer or retry the visual.";
  if (codes.has("MISSING_REQUIRED_LOGO") || codes.has("INVALID_LOGO"))
    return "This design needs a valid brand logo. Add or update your logo, then retry the visual.";
  if (codes.has("FONT_NOT_ALLOWED"))
    return "Your brand font is not available for this design. Choose a supported font, then retry the visual.";
  if (
    codes.has("INVALID_DIMENSIONS") ||
    codes.has("INVALID_MIME_TYPE") ||
    codes.has("DECODE_FAILED")
  )
    return "BrandForge could not validate the rendered image. Retry the visual.";
  return "BrandForge could not validate this design. Retry the visual.";
}

export async function runTemplateRenderQa(
  input: TemplateRenderQaInput,
): Promise<TemplateRenderQaResult> {
  const issues: TemplateRenderQaIssue[] = [];
  let metadata: Metadata;
  try {
    metadata = await sharp(input.rendered.bytes).metadata();
  } catch {
    return {
      passed: false,
      score: 0,
      issues: [
        {
          code: "DECODE_FAILED",
          severity: "error",
          message: "The rendered image cannot be decoded.",
        },
      ],
      renderMetadata: input.rendered.metadata,
    };
  }
  const expected = outputDimensions[input.rendered.metadata.format];
  if (metadata.width !== expected.width || metadata.height !== expected.height)
    issues.push({
      code: "INVALID_DIMENSIONS",
      severity: "error",
      message: "Rendered dimensions do not match the requested output format.",
    });
  const expectedMime =
    input.rendered.mimeType === "image/jpeg" ? "jpeg" : "png";
  if (metadata.format !== expectedMime)
    issues.push({
      code: "INVALID_MIME_TYPE",
      severity: "error",
      message: "Rendered MIME type does not match its output metadata.",
    });
  const measuredBoxOverflow = input.rendered.metadata.textBoxes
    ? Object.values(input.rendered.metadata.textBoxes).some(
        (box) => box.width > box.maximumWidth || box.height > box.maximumHeight,
      )
    : false;
  if (
    measuredBoxOverflow ||
    Object.values(input.rendered.metadata.textLines).some(
      (text) => text.overflow,
    )
  )
    issues.push({
      code: "TEXT_OVERFLOW",
      severity: "error",
      message: "At least one text layer overflowed its template bounds.",
    });
  if (
    contrastRatio(input.brand.foregroundColour, input.brand.backgroundColour) <
    4.5
  )
    issues.push({
      code: "INSUFFICIENT_CONTRAST",
      severity: "error",
      message:
        "Brand foreground and background tokens do not meet 4.5:1 contrast.",
    });
  if (
    input.rendered.metadata.textLines.cta.lines.length &&
    contrastRatio("#FFFFFF", input.brand.primaryColour) < 3
  )
    issues.push({
      code: "INSUFFICIENT_CONTRAST",
      severity: "error",
      message: "CTA text and primary colour do not meet 3:1 contrast.",
    });
  issues.push(...validateAssets(input));
  issues.push(...validateFonts(input));
  if (
    input.template.requirements.requiresLogo &&
    !input.rendered.metadata.logoHash
  )
    issues.push({
      code: "MISSING_REQUIRED_LOGO",
      severity: "error",
      message: "This template requires a logo.",
    });
  if (
    input.rendered.metadata.logoHash &&
    !input.rendered.metadata.logoHash.match(/^[a-f0-9]{64}$/)
  )
    issues.push({
      code: "INVALID_LOGO",
      severity: "error",
      message: "Logo render metadata is invalid.",
    });
  const score = Math.max(
    0,
    100 -
      issues.reduce(
        (total, issue) => total + (issue.severity === "error" ? 20 : 5),
        0,
      ),
  );
  return {
    passed: !issues.some((issue) => issue.severity === "error"),
    score,
    issues,
    renderMetadata: input.rendered.metadata,
  };
}

export async function persistTemplateRenderQaResult(input: {
  workspaceId: string;
  brandId: string;
  creativeVersionId?: string;
  projectId?: string;
  generationJobId?: string;
  result: TemplateRenderQaResult;
}) {
  const database = createSupabaseAdminClient();
  const { data, error } = await database
    .from("template_render_qa_results")
    .insert({
      workspace_id: input.workspaceId,
      brand_id: input.brandId,
      creative_version_id: input.creativeVersionId ?? null,
      template_id: input.result.renderMetadata.templateId,
      template_version: input.result.renderMetadata.templateVersion,
      render_metadata: {
        ...input.result.renderMetadata,
        ...(input.projectId || input.generationJobId
          ? {
              generationContext: {
                ...(input.projectId ? { projectId: input.projectId } : {}),
                ...(input.generationJobId
                  ? { generationJobId: input.generationJobId }
                  : {}),
              },
            }
          : {}),
      },
      passed: input.result.passed,
      score: input.result.score,
      issues: input.result.issues,
    })
    .select("id")
    .single();
  if (error) throw error;
  return data.id as string;
}
