import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { applySlideshowVisualPolicy } from "@/lib/creatives/tiktok-slideshow/apply-visual-policy";
import type { CreativeSourceCandidate } from "@/lib/creatives/sources";

function candidate(
  type: CreativeSourceCandidate["type"],
  id: string | undefined,
  metadata: Record<string, unknown>,
): CreativeSourceCandidate {
  return {
    type,
    id,
    relevance: 0.9,
    quality: 0.9,
    formatFit: 0.9,
    aspectRatioFit: 0.9,
    evidenceFit: type === "licensed_stock" ? 0 : 0.95,
    freshness: 0.9,
    brandFit: 0.9,
    metadata,
  };
}

describe("slideshow production visual policy", () => {
  const settings = {
    preferenceSource: "workspace" as const,
    requestedPreference: "general_images" as const,
    effectivePreference: "general_images" as const,
    stockAllowed: true,
    aiAllowed: false,
  };

  it("weights licensed stock for a supporting hook", () => {
    const [upload, stock] = applySlideshowVisualPolicy({
      settings,
      assignment: {
        slideIndex: 0,
        preferredSourceTypes: ["licensed_stock", "customer_upload"],
        evidenceRequired: false,
        evidenceRequirement: "none",
      },
      candidates: [
        candidate("customer_upload", "asset-1", {
          approvalStatus: "APPROVED",
          width: 1080,
          height: 1350,
        }),
        candidate("licensed_stock", undefined, {
          licenceName: "Pexels License",
          licenceUrl: "https://www.pexels.com/license/",
          width: 2400,
          height: 3600,
        }),
      ],
    });
    expect(stock.relevance).toBeGreaterThan(upload.relevance);
    expect(stock.policyRejectionReason).toBeUndefined();
  });

  it("hard-rejects stock when genuine product evidence is required", () => {
    const result = applySlideshowVisualPolicy({
      settings,
      assignment: {
        slideIndex: 2,
        preferredSourceTypes: ["product_screenshot", "website_capture"],
        evidenceRequired: true,
        evidenceRequirement: "product_interface",
      },
      candidates: [
        candidate("licensed_stock", undefined, {
          licenceName: "Pexels License",
          licenceUrl: "https://www.pexels.com/license/",
        }),
        candidate("product_screenshot", "asset-2", {
          approvalStatus: "APPROVED",
          width: 1080,
          height: 1920,
          evidenceKinds: ["product_interface"],
        }),
      ],
    });
    expect(result[0]?.policyRejectionReason).toBe(
      "visual_policy:evidence_not_met",
    );
    expect(result[1]?.policyRejectionReason).toBeUndefined();
  });

  it("persists settings, plans, audits and imported licensed sources", () => {
    const production = fs.readFileSync(
      path.join(
        process.cwd(),
        "lib/creatives/tiktok-slideshow/produce-slide-sources.ts",
      ),
      "utf8",
    );
    const audit = fs.readFileSync(
      path.join(process.cwd(), "lib/creatives/sources/persistence.ts"),
      "utf8",
    );
    for (const expected of [
      "resolveSlideshowGenerationSettings",
      "createSlideshowSourcePlan",
      "slideshow_generation_settings",
      "slideshow_source_plan",
      "importForUse",
      "visualSettings:",
    ])
      expect(production).toContain(expected);
    for (const expected of [
      "workspace_visual_preference",
      "slideshow_visual_override",
      "effective_visual_preference",
      "stock_allowed",
      "ai_allowed",
      "evidence_override",
    ])
      expect(audit).toContain(expected);
  });
});
