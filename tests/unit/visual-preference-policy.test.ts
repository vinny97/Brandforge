import { describe, expect, it } from "vitest";
import {
  applyVisualPreferencePolicy,
  preferenceWeightForSource,
  visualPreferenceWeights,
  type VisualPreferenceCandidate,
} from "@/lib/creatives/sources/visual-preference-policy";

const candidate = (
  id: string,
  sourceType: VisualPreferenceCandidate["sourceType"],
  overrides: Partial<VisualPreferenceCandidate> = {},
): VisualPreferenceCandidate => ({
  id,
  sourceType,
  baseScore: 0.9,
  approvalStatus: "APPROVED",
  width: 1080,
  height: 1350,
  semanticRelevance: 0.9,
  ...overrides,
});

describe("slideshow visual preference policy", () => {
  it("uses the required preference weights", () => {
    expect(visualPreferenceWeights.real_assets.customer_upload).toBe(1);
    expect(visualPreferenceWeights.real_assets.licensed_stock).toBe(0.2);
    expect(visualPreferenceWeights.balanced.licensed_stock).toBe(0.78);
    expect(visualPreferenceWeights.general_images.licensed_stock).toBe(1);
    expect(
      preferenceWeightForSource({
        preference: "general_images",
        sourceType: "ai_supporting_visual",
        aiAllowed: true,
      }),
    ).toBe(0.85);
  });

  it("filters for genuine evidence before applying general-image weights", () => {
    const result = applyVisualPreferencePolicy({
      preference: "general_images",
      evidenceRequirement: "product_interface",
      stockAllowed: true,
      aiAllowed: true,
      candidates: [
        candidate("stock", "licensed_stock", {
          licenceName: "Provider licence",
          licenceUrl: "https://stock.example/licence",
        }),
        candidate("ai", "ai_supporting_visual"),
        candidate("screenshot", "product_screenshot", {
          evidenceKinds: ["product_interface", "product_feature"],
        }),
      ],
    });
    expect(result.selected?.id).toBe("screenshot");
    expect(result.selected?.evidenceOverride).toBe(true);
    expect(result.rejected).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          candidate: expect.objectContaining({ id: "stock" }),
          reason: "evidence_not_met",
        }),
        expect.objectContaining({
          candidate: expect.objectContaining({ id: "ai" }),
          reason: "evidence_not_met",
        }),
      ]),
    );
  });

  it("never makes unapproved or excluded real assets eligible", () => {
    const result = applyVisualPreferencePolicy({
      preference: "real_assets",
      evidenceRequirement: "none",
      stockAllowed: false,
      aiAllowed: false,
      candidates: [
        candidate("pending", "approved_website_asset", {
          approvalStatus: "PENDING",
        }),
        candidate("excluded", "customer_upload", { excluded: true }),
      ],
    });
    expect(result.eligible).toEqual([]);
    expect(result.rejected.map((item) => item.reason)).toEqual([
      "unapproved",
      "excluded",
    ]);
  });

  it("enforces stock and AI permissions separately", () => {
    const result = applyVisualPreferencePolicy({
      preference: "general_images",
      evidenceRequirement: "none",
      stockAllowed: false,
      aiAllowed: false,
      candidates: [
        candidate("stock", "licensed_stock", {
          licenceName: "Provider licence",
          licenceUrl: "https://stock.example/licence",
        }),
        candidate("ai", "ai_supporting_visual"),
        candidate("structured", "structured_visual"),
      ],
    });
    expect(result.selected?.id).toBe("structured");
    expect(result.rejected.map((item) => item.reason)).toEqual([
      "stock_disabled",
      "ai_disabled",
    ]);
  });

  it("rejects missing stock provenance, low resolution, duplicates and irrelevant candidates", () => {
    const result = applyVisualPreferencePolicy({
      preference: "balanced",
      evidenceRequirement: "none",
      stockAllowed: true,
      aiAllowed: false,
      candidates: [
        candidate("unlicensed", "licensed_stock"),
        candidate("small", "customer_upload", { width: 200, height: 200 }),
        candidate("duplicate", "asset_variation", {
          duplicateWithoutPurpose: true,
        }),
        candidate("irrelevant", "structured_visual", {
          semanticRelevance: 0.2,
        }),
      ],
    });
    expect(result.rejected.map((item) => item.reason)).toEqual([
      "licence_missing",
      "too_small",
      "duplicate_without_purpose",
      "not_semantically_relevant",
    ]);
  });

  it("applies business-category preferences only after eligibility", () => {
    const result = applyVisualPreferencePolicy({
      preference: "balanced",
      evidenceRequirement: "none",
      stockAllowed: true,
      aiAllowed: false,
      businessType: "SaaS software",
      candidates: [
        candidate("screenshot", "product_screenshot", { baseScore: 0.82 }),
        candidate("upload", "customer_upload", { baseScore: 0.82 }),
      ],
    });
    expect(result.selected?.id).toBe("screenshot");
    expect(result.selected?.businessTypeWeight).toBeGreaterThan(1);
  });
});
