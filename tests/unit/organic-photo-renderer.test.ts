import sharp from "sharp";
import { describe, expect, it } from "vitest";
import type { AssetPolicyRecord } from "@/lib/assets/asset-policy";
import { renderOrganicPhoto } from "@/lib/creatives/organic-photo-renderer";

function record(overrides: Partial<AssetPolicyRecord> = {}): AssetPolicyRecord {
  return {
    id: "asset",
    workspace_id: "workspace",
    brand_id: "brand",
    source: "UPLOAD",
    type: "RESULT_IMAGE",
    mime_type: "image/jpeg",
    width: 1400,
    height: 900,
    approval_status: "APPROVED",
    eligibility_status: "READY_TO_USE",
    is_preferred: false,
    do_not_use: false,
    subject_tags: ["salon result"],
    metadata: {},
    ...overrides,
  };
}
async function image(width = 1400, height = 900) {
  return sharp({
    create: {
      width,
      height,
      channels: 3,
      background: { r: 220, g: 60, b: 80 },
    },
  })
    .png()
    .toBuffer();
}
async function render(
  asset: AssetPolicyRecord,
  strategy: "PHOTO_ONLY" | "MINIMAL_BRANDED_PHOTO" = "PHOTO_ONLY",
) {
  const bytes = await image();
  return renderOrganicPhoto({
    presentationStrategy: strategy,
    assets: [asset],
    outputFormat: "INSTAGRAM_PORTRAIT",
    relevanceTags: ["salon", "result"],
    loadAsset: async () => bytes,
    brand: { accentColour: "#00FF00", label: "Fresh result" },
  });
}

describe("organic photo renderer", () => {
  it.each([
    "salon result",
    "product lifestyle",
    "app dashboard",
    "completed kitchen job",
  ])("renders a strong real %s as PHOTO_ONLY", async (tag) => {
    const type = tag.includes("dashboard")
      ? "SCREENSHOT"
      : tag.includes("product")
        ? "PRODUCT_IMAGE"
        : "RESULT_IMAGE";
    const result = await render(record({ type, subject_tags: [tag] }));
    expect(result.rendered).toBe(true);
    if (result.rendered) {
      expect(result.provenance.presentationStrategy).toBe("PHOTO_ONLY");
      expect(result.width).toBe(1080);
      expect(result.height).toBe(1350);
      expect(result.provenance.brandingApplied).toBe(false);
    }
  });
  it("adds only subtle branding to the real photo", async () => {
    const plain = await render(record());
    const branded = await render(record(), "MINIMAL_BRANDED_PHOTO");
    expect(branded.rendered).toBe(true);
    if (branded.rendered && plain.rendered) {
      expect(branded.provenance.brandingApplied).toBe(true);
      expect(
        Buffer.compare(Buffer.from(branded.bytes), Buffer.from(plain.bytes)),
      ).not.toBe(0);
    }
  });
  it("does not render a tiny asset", async () => {
    const result = await render(record({ width: 80, height: 80 }));
    expect(result).toMatchObject({
      rendered: false,
      fallbackReason: "NO_MATCH",
    });
  });
  it("returns a clean no-match without an asset", async () => {
    const result = await renderOrganicPhoto({
      presentationStrategy: "PHOTO_ONLY",
      assets: [],
      outputFormat: "INSTAGRAM_SQUARE",
      loadAsset: async () => image(),
    });
    expect(result).toMatchObject({
      rendered: false,
      fallbackReason: "NO_MATCH",
    });
  });
  it("crops without stretching", async () => {
    const result = await render(record({ width: 1800, height: 600 }));
    expect(result.rendered).toBe(true);
    if (result.rendered) {
      const metadata = await sharp(result.bytes).metadata();
      expect(metadata.width).toBe(1080);
      expect(metadata.height).toBe(1350);
      expect(result.provenance.cropMode).toBe("COVER");
    }
  });
});
