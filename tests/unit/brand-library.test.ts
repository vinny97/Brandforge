import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { brandAssetLibraryCategoryFromAsset } from "@/lib/assets/library-categories";
import { detectWebsiteTypography } from "@/lib/websites/font-detection";

const read = (path: string) => readFileSync(path, "utf8");

describe("Brand image library", () => {
  it("keeps uploaded assets in their customer-facing category", () => {
    expect(
      brandAssetLibraryCategoryFromAsset({
        type: "REFERENCE_IMAGE",
        metadata: { libraryCategory: "PEOPLE" },
      }),
    ).toBe("PEOPLE");
    expect(
      brandAssetLibraryCategoryFromAsset({
        type: "PRODUCT_IMAGE",
        metadata: {},
      }),
    ).toBe("PRODUCTS");
    expect(
      brandAssetLibraryCategoryFromAsset({
        type: "REFERENCE_IMAGE",
        metadata: {},
        subject_tags: ["culture"],
      }),
    ).toBe("CULTURE");
  });

  it("uses the existing approved asset pipeline for multi-image uploads", () => {
    const action = read("app/actions/asset-management.ts");
    const upload = read("lib/assets/upload-service.ts");
    const component = read("components/brand/brand-image-library.tsx");
    expect(action).toContain("uploadBrandAssets");
    expect(action).toContain('.getAll("files")');
    expect(upload).toContain('approval_status: "APPROVED"');
    expect(upload).toContain('eligibility_status: "READY_TO_USE"');
    expect(upload).toContain("libraryCategory");
    expect(component).toContain("brandAssetLibraryCategories.map");
    expect(component).toContain("multiple");
  });

  it("shows connected, scanned and manually added social profiles in Brand", () => {
    const page = read("app/app/brands/[brandId]/page.tsx");
    const social = read("components/brand/brand-social-profiles.tsx");
    expect(page).toContain("<BrandSocialProfiles");
    expect(social).toContain("Found on your website");
    expect(social).toContain("Not yours?");
    expect(social).toContain("Manage publishing connections");
  });
});

describe("Website typography detection", () => {
  it("distinguishes heading and body families, including CSS variables", () => {
    expect(
      detectWebsiteTypography({
        styleBlocks: [
          `:root { --heading-font: "Playfair Display"; --body-font: Inter; }
           h1, h2 { font-family: var(--heading-font), serif; }
           body, p { font-family: var(--body-font), sans-serif; }`,
        ],
      }),
    ).toMatchObject({
      headingFont: "Playfair Display",
      bodyFont: "Inter",
    });
  });

  it("falls back to linked font families when a stylesheet has no mapping", () => {
    expect(
      detectWebsiteTypography({
        styleBlocks: [],
        linkedFontFamilies: ["Manrope", "Source Sans 3"],
      }),
    ).toMatchObject({
      headingFont: "Manrope",
      bodyFont: "Source Sans 3",
    });
  });
});
