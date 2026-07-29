import { readFileSync } from "node:fs";
import sharp from "sharp";
import { describe, expect, it } from "vitest";

import { internalTemplateDefinitions } from "@/lib/templates/internal-template-definitions";
import {
  runTemplateRenderQa,
  templateRenderQaUserMessage,
} from "@/lib/templates/render-qa";
import { SharpSvgTemplateRendererV2 } from "@/lib/templates/sharp-svg-renderer-v2";

const template = {
  ...internalTemplateDefinitions[0]!,
  status: "QUALIFIED" as const,
};
const brand = {
  name: "Harbour and Hearth",
  primaryColour: "#222222",
  accentColour: "#99E845",
  backgroundColour: "#19172F",
  foregroundColour: "#FFFFFF",
};
const asset = {
  id: "asset-1",
  workspace_id: "workspace-1",
  brand_id: "brand-1",
  source: "UPLOAD",
  type: "IMAGE",
  mime_type: "image/png",
  width: 1200,
  height: 1200,
  approval_status: "APPROVED" as const,
  eligibility_status: "READY_TO_USE" as const,
  is_preferred: false,
  do_not_use: false,
};
const generationService = readFileSync(
  new URL("../../lib/creatives/generation-service.ts", import.meta.url),
  "utf8",
);

async function rendered() {
  const image = await sharp({
    create: { width: 1200, height: 1200, channels: 3, background: "#E07A5F" },
  })
    .png()
    .toBuffer();
  return new SharpSvgTemplateRendererV2().render({
    template,
    format: "INSTAGRAM_PORTRAIT",
    platform: "INSTAGRAM",
    brand,
    approvedImages: [image],
    copy: { headline: "Made for daily rituals", cta: "Visit" },
  });
}

describe("template render QA", () => {
  it("passes a decodable render with approved brand assets, allowed fonts, and valid contrast", async () => {
    const result = await runTemplateRenderQa({
      rendered: await rendered(),
      template,
      brand,
      workspaceId: "workspace-1",
      brandId: "brand-1",
      sourceAssets: [asset],
    });

    expect(result.passed).toBe(true);
    expect(result.score).toBe(100);
  });

  it("rejects cross-tenant, rejected, do-not-use, unsuitable assets and unapproved fonts", async () => {
    const result = await runTemplateRenderQa({
      rendered: await rendered(),
      template,
      brand: { ...brand, headingFont: "Unapproved Font" },
      workspaceId: "workspace-1",
      brandId: "brand-1",
      sourceAssets: [
        {
          ...asset,
          workspace_id: "workspace-2",
          approval_status: "REJECTED",
          do_not_use: true,
          eligibility_status: "UNSUITABLE",
        },
      ],
    });

    expect(result.passed).toBe(false);
    expect(result.issues.map((issue) => issue.code)).toEqual(
      expect.arrayContaining([
        "ASSET_CROSS_TENANT",
        "ASSET_NOT_APPROVED",
        "ASSET_DO_NOT_USE",
        "ASSET_UNSUITABLE",
        "FONT_NOT_ALLOWED",
      ]),
    );
  });

  it("rejects low-contrast render tokens and detects a missing required logo", async () => {
    const result = await runTemplateRenderQa({
      rendered: await rendered(),
      template: {
        ...template,
        requirements: { ...template.requirements, requiresLogo: true },
      },
      brand: {
        ...brand,
        foregroundColour: "#222222",
        backgroundColour: "#111111",
        primaryColour: "#99E845",
      },
      workspaceId: "workspace-1",
      brandId: "brand-1",
      sourceAssets: [asset],
    });

    expect(result.issues.map((issue) => issue.code)).toEqual(
      expect.arrayContaining([
        "INSUFFICIENT_CONTRAST",
        "MISSING_REQUIRED_LOGO",
      ]),
    );
  });

  it("rejects measured text boxes that exceed their declared safe region", async () => {
    const image = await rendered();
    image.metadata.textBoxes = {
      headline: {
        x: 80,
        y: 700,
        width: 920,
        height: 120,
        maximumWidth: 900,
        maximumHeight: 140,
        fontSize: 72,
      },
      supportingText: {
        x: 80,
        y: 850,
        width: 600,
        height: 80,
        maximumWidth: 900,
        maximumHeight: 120,
        fontSize: 32,
      },
      cta: {
        x: 80,
        y: 1100,
        width: 120,
        height: 22,
        maximumWidth: 240,
        maximumHeight: 60,
        fontSize: 20,
      },
    };
    const result = await runTemplateRenderQa({
      rendered: image,
      template,
      brand,
      workspaceId: "workspace-1",
      brandId: "brand-1",
      sourceAssets: [asset],
    });

    expect(result.passed).toBe(false);
    expect(result.issues.map((issue) => issue.code)).toContain("TEXT_OVERFLOW");
  });

  it("returns a clear, actionable message for a failed asset check", async () => {
    const result = await runTemplateRenderQa({
      rendered: await rendered(),
      template,
      brand,
      workspaceId: "workspace-1",
      brandId: "brand-1",
      sourceAssets: [{ ...asset, eligibility_status: "NEEDS_REVIEW" }],
    });

    expect(templateRenderQaUserMessage(result)).toContain("needs review");
  });

  it("persists and logs a failed QA result before failing the generation job", () => {
    const failedQa = generationService.indexOf(
      "BrandForge template render QA failed",
    );
    const persistedQa = generationService.indexOf(
      "BrandForge could not persist failed template render QA",
    );
    const thrownQa = generationService.indexOf(
      "throw new TemplateRenderQaError(templateQa)",
    );

    expect(failedQa).toBeGreaterThan(-1);
    expect(persistedQa).toBeGreaterThan(failedQa);
    expect(thrownQa).toBeGreaterThan(persistedQa);
    expect(generationService).toContain("generationJobId: job.id");
  });
});
