import { describe, expect, it } from "vitest";
import { assessBrandVisualReadiness } from "@/lib/creatives/assets";

const asset = (overrides: Record<string, unknown> = {}) => ({
  approval_status: "APPROVED",
  eligibility_status: "READY_TO_USE",
  do_not_use: false,
  width: 1080,
  height: 1350,
  type: "PRODUCT_IMAGE",
  subject_tags: ["product"],
  metadata: { classification: "product_photo" },
  ...overrides,
});

describe("brand visual readiness", () => {
  it("marks a varied, high-quality library as strong", () => {
    const result = assessBrandVisualReadiness({
      businessType: "SaaS software",
      assets: [
        asset({
          type: "SCREENSHOT",
          metadata: { classification: "product_screenshot" },
        }),
        asset({ metadata: { classification: "founder_photo" } }),
        asset({ metadata: { classification: "product_photo" } }),
        asset({ metadata: { classification: "background" } }),
        asset({ metadata: { classification: "service_photo" } }),
      ],
    });
    expect(result.status).toBe("strong");
    expect(result.screenshotAvailable).toBe(true);
    expect(result.recommendation).toBeNull();
  });

  it("does not count pending, rejected, or excluded images", () => {
    const result = assessBrandVisualReadiness({
      assets: [
        asset({ approval_status: "PENDING" }),
        asset({ approval_status: "REJECTED" }),
        asset({ do_not_use: true }),
      ],
    });
    expect(result.status).toBe("insufficient");
    expect(result.approvedAssetCount).toBe(0);
    expect(result.recommendation).toContain("3–5 genuine");
  });

  it("warns product-led businesses when genuine product evidence is missing", () => {
    const result = assessBrandVisualReadiness({
      businessType: "Ecommerce",
      expectedProductOrServiceCount: 3,
      assets: [
        asset({ metadata: { classification: "team_photo" } }),
        asset({ metadata: { classification: "location_photo" } }),
      ],
    });
    expect(["insufficient", "limited"]).toContain(result.status);
  });
});
