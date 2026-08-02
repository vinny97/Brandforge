import { describe, expect, it } from "vitest";
import {
  classifyWebsiteImage,
  rankEligibleAssets,
  selectAssetsForRequest,
  tenantReasonForAsset,
  type AssetPolicyRecord,
} from "@/lib/assets/asset-policy";

const input = {
  minimumWidth: 600,
  minimumHeight: 600,
  preferredAspectRatios: ["1:1"],
  allowedSourceTypes: ["CUSTOMER_UPLOAD", "WEBSITE", "BRAND_LIBRARY"] as Array<
    "CUSTOMER_UPLOAD" | "WEBSITE" | "BRAND_LIBRARY"
  >,
};

function asset(overrides: Partial<AssetPolicyRecord>): AssetPolicyRecord {
  return {
    id: "asset-a",
    workspace_id: "workspace-a",
    brand_id: "brand-a",
    source: "UPLOAD",
    type: "PRODUCT_IMAGE",
    mime_type: "image/jpeg",
    width: 1080,
    height: 1080,
    approval_status: "APPROVED",
    eligibility_status: "READY_TO_USE",
    is_preferred: false,
    do_not_use: false,
    ...overrides,
  };
}

describe("asset selection policy", () => {
  it("prioritises preferred uploads, then uploads, then preferred website assets", () => {
    const result = rankEligibleAssets(
      [
        asset({ id: "website", source: "WEBSITE_IMPORT", is_preferred: true }),
        asset({ id: "upload" }),
        asset({ id: "preferred-upload", is_preferred: true }),
      ],
      input,
    );
    expect(result.eligible.map((item) => item.id)).toEqual([
      "preferred-upload",
      "upload",
      "website",
    ]);
  });

  it("ranks relevant media above a preferred but unrelated asset", () => {
    const result = selectAssetsForRequest(
      [
        asset({
          id: "preferred-exterior",
          is_preferred: true,
          subject_tags: ["exterior", "premises"],
          metadata: { source_url: "https://restaurant.example/about" },
        }),
        asset({
          id: "dessert",
          subject_tags: ["chocolate", "dessert"],
          metadata: {
            source_url: "https://restaurant.example/menu/chocolate-dessert",
          },
        }),
      ],
      {
        ...input,
        requiredImageCount: 1,
        relevanceTags: ["Promote our new chocolate dessert"],
        requestedPostType: "PRODUCT_SHOWCASE",
        requireRelevantAsset: true,
      },
    );

    expect(result.assets.map((item) => item.id)).toEqual(["dessert"]);
    expect(result.selectionReasonCodes).toContain("RELEVANCE_MATCH");
    expect(result.excluded).toContainEqual({
      assetId: "preferred-exterior",
      reasonCode: "ASSET_NOT_RELEVANT",
    });
  });

  it("requires another source when no approved image is relevant to the brief", () => {
    const result = selectAssetsForRequest(
      [asset({ id: "exterior", subject_tags: ["exterior"] })],
      {
        ...input,
        requiredImageCount: 1,
        relevanceTags: ["chocolate dessert"],
        requireRelevantAsset: true,
      },
    );

    expect(result).toMatchObject({
      assets: [],
      fallback: "USER_INPUT_REQUIRED",
      selectionReasonCodes: ["USER_INPUT_REQUIRED"],
    });
    expect(result.excluded).toContainEqual({
      assetId: "exterior",
      reasonCode: "ASSET_NOT_RELEVANT",
    });
  });

  it("uses the requested post type as a relevance signal", () => {
    const result = selectAssetsForRequest(
      [
        asset({
          id: "testimonial",
          subject_tags: ["testimonial", "customer story"],
        }),
        asset({ id: "product", subject_tags: ["product"] }),
      ],
      {
        ...input,
        requiredImageCount: 1,
        relevanceTags: ["A story from our community"],
        requestedPostType: "TESTIMONIAL",
        requireRelevantAsset: true,
      },
    );

    expect(result.assets.map((item) => item.id)).toEqual(["testimonial"]);
  });

  it("uses the page context from a website asset to select product evidence", () => {
    const result = selectAssetsForRequest(
      [
        asset({
          id: "signal-dashboard",
          source: "WEBSITE_IMPORT",
          type: "SCREENSHOT",
          width: 1600,
          height: 900,
          subject_tags: ["product_screenshot"],
          metadata: {
            sourcePageUrl: "https://influocial.co.uk/signal",
            sourcePageTitle: "Signal | Influocial",
            sourcePageHeading: "See the creators behind the campaign",
            relatedProductOrService: "Signal",
          },
        }),
      ],
      {
        ...input,
        allowedSourceTypes: ["WEBSITE", "SCREENSHOT"],
        requiredImageCount: 1,
        relevanceTags: ["Promote Signal creator insights"],
        requireRelevantAsset: true,
        allowFlexibleAspectRatio: true,
      },
    );
    expect(result.assets.map((item) => item.id)).toEqual(["signal-dashboard"]);
    expect(result.selectionReasonCodes).toContain("RELEVANCE_MATCH");
  });

  it("permits a real wide screenshot when the renderer can frame it safely", () => {
    const result = selectAssetsForRequest(
      [
        asset({
          id: "wide-screenshot",
          source: "WEBSITE_IMPORT",
          type: "SCREENSHOT",
          width: 1600,
          height: 900,
        }),
      ],
      {
        ...input,
        allowedSourceTypes: ["WEBSITE", "SCREENSHOT"],
        requiredImageCount: 1,
        allowFlexibleAspectRatio: true,
      },
    );
    expect(result.assets.map((item) => item.id)).toEqual(["wide-screenshot"]);
  });

  it("avoids a recently used asset when an equally relevant alternative exists", () => {
    const result = selectAssetsForRequest(
      [
        asset({ id: "recent", subject_tags: ["chocolate", "dessert"] }),
        asset({ id: "fresh", subject_tags: ["chocolate", "dessert"] }),
      ],
      {
        ...input,
        requiredImageCount: 1,
        relevanceTags: ["chocolate dessert"],
        requireRelevantAsset: true,
        recentAssetIds: ["recent"],
      },
    );

    expect(result.assets.map((item) => item.id)).toEqual(["fresh"]);
    expect(result.selectionReasonCodes).toContain("RECENT_USAGE_AVOIDED");
  });

  it("hard-excludes do-not-use, pending, rejected, review-only, unsuitable and undersized assets", () => {
    const result = rankEligibleAssets(
      [
        asset({ id: "do-not-use", is_preferred: true, do_not_use: true }),
        asset({ id: "pending", approval_status: "PENDING" }),
        asset({ id: "rejected", approval_status: "REJECTED" }),
        asset({ id: "needs-review", eligibility_status: "NEEDS_REVIEW" }),
        asset({ id: "unsuitable", eligibility_status: "UNSUITABLE" }),
        asset({ id: "small", width: 300, height: 300 }),
      ],
      input,
    );
    expect(result.eligible).toEqual([]);
    expect(result.excluded.map((item) => item.reasonCode)).toEqual([
      "ASSET_DO_NOT_USE",
      "ASSET_PENDING_APPROVAL",
      "NO_APPROVED_ASSETS",
      "ASSET_NEEDS_REVIEW",
      "ASSET_UNSUITABLE",
      "ASSET_TOO_SMALL",
    ]);
  });

  it("keeps the first candidate for a duplicate source fingerprint", () => {
    const result = rankEligibleAssets(
      [
        asset({ id: "first", source_fingerprint: "same" }),
        asset({ id: "second", source_fingerprint: "same" }),
      ],
      input,
    );
    expect(result.eligible.map((item) => item.id)).toEqual(["first"]);
    expect(result.excluded).toContainEqual({
      assetId: "second",
      reasonCode: "ASSET_DUPLICATE",
    });
  });

  it("classifies website media from reliable technical signals", () => {
    expect(
      classifyWebsiteImage({
        mimeType: "image/jpeg",
        width: 1200,
        height: 1200,
        assetUrl: "https://example.com/product.jpg",
        duplicate: false,
      }),
    ).toBe("READY_TO_USE");
    expect(
      classifyWebsiteImage({
        mimeType: "image/jpeg",
        width: 480,
        height: 480,
        assetUrl: "https://example.com/product.jpg",
        duplicate: false,
      }),
    ).toBe("NEEDS_REVIEW");
    expect(
      classifyWebsiteImage({
        mimeType: "image/png",
        width: 24,
        height: 24,
        assetUrl: "https://example.com/favicon.png",
        duplicate: false,
      }),
    ).toBe("UNSUITABLE");
    expect(
      classifyWebsiteImage({
        mimeType: "image/jpeg",
        width: 1200,
        height: 1200,
        assetUrl: "https://example.com/product.jpg",
        duplicate: true,
      }),
    ).toBe("UNSUITABLE");
  });

  it("reports cross-tenant assets without selecting them", () => {
    expect(
      tenantReasonForAsset(
        asset({ workspace_id: "workspace-b" }),
        "workspace-a",
        "brand-a",
      ),
    ).toBe("ASSET_CROSS_TENANT");
    expect(
      tenantReasonForAsset(
        asset({ brand_id: "brand-b" }),
        "workspace-a",
        "brand-a",
      ),
    ).toBe("ASSET_CROSS_TENANT");
  });

  it("requires another source when no asset qualifies or enough images are unavailable", () => {
    expect(
      selectAssetsForRequest([], { ...input, requiredImageCount: 1 }),
    ).toMatchObject({
      fallback: "USER_INPUT_REQUIRED",
      reasonCodes: ["NO_APPROVED_ASSETS"],
    });
    expect(
      selectAssetsForRequest([asset({ id: "one" })], {
        ...input,
        requiredImageCount: 2,
      }),
    ).toMatchObject({
      fallback: "USER_INPUT_REQUIRED",
    });
  });
});
