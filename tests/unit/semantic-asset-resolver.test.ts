import { describe, expect, it } from "vitest";
import { resolveSemanticAssets } from "@/lib/assets/semantic-asset-resolver";
import type { AssetPolicyRecord } from "@/lib/assets/asset-policy";

function asset(overrides: Partial<AssetPolicyRecord> = {}): AssetPolicyRecord {
  return {
    id: crypto.randomUUID(),
    workspace_id: "workspace",
    brand_id: "brand",
    source: "UPLOAD",
    type: "PRODUCT_IMAGE",
    mime_type: "image/jpeg",
    width: 1200,
    height: 1200,
    approval_status: "APPROVED",
    eligibility_status: "READY_TO_USE",
    is_preferred: false,
    do_not_use: false,
    subject_tags: ["hydration product"],
    metadata: {},
    ...overrides,
  };
}
function resolve(
  assets: AssetPolicyRecord[],
  requiredSlots: Parameters<
    typeof resolveSemanticAssets
  >[0]["requiredSlots"] = ["product_image"],
) {
  return resolveSemanticAssets({
    assets,
    requiredSlots,
    relevanceTags: ["hydration", "product"],
  });
}

describe("semantic asset resolver", () => {
  it("keeps an equally relevant upload ahead of a website asset", () => {
    const upload = asset({ id: "upload" });
    const website = asset({ id: "website", source: "WEBSITE_IMPORT" });
    expect(
      resolve([website, upload]).slots.product_image.selected?.assetId,
    ).toBe("upload");
  });
  it("prefers a relevant website product over an unrelated upload", () => {
    const upload = asset({ id: "upload", subject_tags: ["office team"] });
    const website = asset({ id: "website", source: "WEBSITE_IMPORT" });
    expect(
      resolve([upload, website]).slots.product_image.selected?.assetId,
    ).toBe("website");
  });
  it("rejects tiny website assets cleanly", () => {
    const tiny = asset({
      id: "tiny",
      source: "WEBSITE_IMPORT",
      width: 80,
      height: 80,
    });
    const item = resolve([tiny]).slots.product_image;
    expect(item.selected).toBeNull();
    expect(
      item.candidates.some(
        (candidate) => candidate.rejectionReason === "ASSET_TOO_SMALL",
      ),
    ).toBe(true);
  });
  it("marks duplicates as rejected", () => {
    const first = asset({ id: "one", source_fingerprint: "same" });
    const duplicate = asset({ id: "two", source_fingerprint: "same" });
    expect(
      resolve([first, duplicate]).slots.product_image.candidates.some(
        (candidate) => candidate.rejectionReason === "ASSET_DUPLICATE",
      ),
    ).toBe(true);
  });
  it("resolves SaaS screenshots", () => {
    const screenshot = asset({
      id: "screen",
      type: "SCREENSHOT",
      subject_tags: ["app dashboard"],
    });
    expect(
      resolve([screenshot], ["app_screenshot"]).slots.app_screenshot.selected
        ?.assetId,
    ).toBe("screen");
  });
  it("accepts a verified before-after pair", () => {
    const before = asset({
      id: "before",
      type: "BEFORE_RESULT_IMAGE",
      metadata: { pairKey: "kitchen-42" },
    });
    const after = asset({
      id: "after",
      type: "AFTER_RESULT_IMAGE",
      metadata: { pairKey: "kitchen-42" },
    });
    expect(
      resolve([before, after], ["before_image", "after_image"]).beforeAfterPair
        .valid,
    ).toBe(true);
  });
  it("rejects unrelated before-after images", () => {
    const before = asset({
      type: "BEFORE_RESULT_IMAGE",
      metadata: { pairKey: "kitchen" },
    });
    const after = asset({
      type: "AFTER_RESULT_IMAGE",
      metadata: { pairKey: "hair" },
    });
    expect(
      resolve([before, after], ["before_image", "after_image"]).beforeAfterPair
        .valid,
    ).toBe(false);
  });
  it("returns a clean no-match result for a missing required slot", () => {
    expect(resolve([], ["person_image"]).slots.person_image).toMatchObject({
      selected: null,
      noMatchReason: "NO_COMPATIBLE_APPROVED_ASSET",
    });
  });
});
