import { describe, expect, it } from "vitest";

import { editorialPhotoHeadlineHtml } from "@/lib/creatives/html-renderer/html-social-renderer";

describe("HTML social renderer template", () => {
  it("creates an organic-social document with responsive typography and no fixed text coordinates", () => {
    const html = editorialPhotoHeadlineHtml({
      width: 1080,
      height: 1350,
      templateId: "editorial-photo-headline-01",
      content: {
        headline:
          "Why your customers remember useful content more than constant promotions",
        eyebrow: "Content strategy",
      },
      brand: { name: "BrandForge" },
      assets: {},
    });
    expect(html).toContain("text-wrap: balance");
    expect(html).toContain("object-fit: cover");
    expect(html).toContain("Why your customers remember useful content");
    expect(html).toContain("BrandForge");
    expect(html).not.toContain("<svg");
  });
});
