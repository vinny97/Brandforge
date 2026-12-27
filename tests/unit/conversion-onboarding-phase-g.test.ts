import { describe, expect, it, afterEach } from "vitest";
import {
  buildOnboardingClaimNextPath,
  extractOnboardingClaim,
} from "@/lib/onboarding/conversion/claim-path";
import {
  isConversionOnboardingEnabledForWorkspace,
  isConversionOnboardingV1Enabled,
} from "@/lib/config/features";
import { customerCopyForPlannedIdeas } from "@/lib/onboarding/conversion/copy";
import {
  canShowAsPremiumPreview,
  evaluateOnboardingPreviewQuality,
} from "@/lib/onboarding/conversion/quality-gate";
import { selectPremiumPreviewTrio } from "@/lib/onboarding/conversion/first-week-strategy";
import { buildPreviewContent } from "@/lib/onboarding/preview-content";

describe("conversion onboarding Phase G smoke", () => {
  const originalFlag = process.env.FEATURE_CONVERSION_ONBOARDING_V1;
  const originalAllow = process.env.CONVERSION_ONBOARDING_WORKSPACE_ALLOWLIST;

  afterEach(() => {
    process.env.FEATURE_CONVERSION_ONBOARDING_V1 = originalFlag;
    process.env.CONVERSION_ONBOARDING_WORKSPACE_ALLOWLIST = originalAllow;
  });

  it("builds and extracts safe claim paths", () => {
    expect(buildOnboardingClaimNextPath("abc123_TOKEN-x")).toBe(
      "/app/onboarding?onboardingClaim=abc123_TOKEN-x",
    );
    expect(buildOnboardingClaimNextPath("bad token!")).toBe("/app/onboarding");
    expect(extractOnboardingClaim({ onboardingClaim: "tok_1" })).toBe("tok_1");
    expect(
      extractOnboardingClaim(new URLSearchParams("claimToken=tok_2")),
    ).toBe("tok_2");
    expect(extractOnboardingClaim({})).toBeNull();
  });

  it("enables for all workspaces when allowlist is empty, or restricts when allowlist is set", () => {
    process.env.FEATURE_CONVERSION_ONBOARDING_V1 = "true";
    process.env.CONVERSION_ONBOARDING_WORKSPACE_ALLOWLIST = "";
    expect(isConversionOnboardingV1Enabled()).toBe(true);
    expect(isConversionOnboardingEnabledForWorkspace("any-workspace")).toBe(
      true,
    );
    expect(isConversionOnboardingEnabledForWorkspace(null)).toBe(false);

    process.env.CONVERSION_ONBOARDING_WORKSPACE_ALLOWLIST = "ws-a, ws-b";
    expect(isConversionOnboardingEnabledForWorkspace("ws-a")).toBe(true);
    expect(isConversionOnboardingEnabledForWorkspace("ws-c")).toBe(false);
    expect(isConversionOnboardingEnabledForWorkspace(null)).toBe(false);

    process.env.FEATURE_CONVERSION_ONBOARDING_V1 = "false";
    expect(isConversionOnboardingEnabledForWorkspace("ws-a")).toBe(false);
  });

  it("does not auto-enable conversion when related services are on", () => {
    delete process.env.FEATURE_CONVERSION_ONBOARDING_V1;
    process.env.FEATURE_POST_REGISTRATION_ONBOARDING = "true";
    process.env.FEATURE_FIRECRAWL_BUSINESS_SCAN = "true";
    expect(isConversionOnboardingV1Enabled()).toBe(false);

    process.env.FEATURE_CONVERSION_ONBOARDING_V1 = "false";
    expect(isConversionOnboardingV1Enabled()).toBe(false);
  });

  it("keeps upgrade copy honest about planned vs rendered", () => {
    expect(customerCopyForPlannedIdeas(18, 0)).toMatch(/planned 18 more/i);
    expect(customerCopyForPlannedIdeas(20, 20)).toMatch(/ready to go/i);
  });

  it("requires three QA passes before premium preview is showable", () => {
    const pass = evaluateOnboardingPreviewQuality({
      generatedPostId: "1",
      headline: "Acme Tools for builders",
      caption: "Acme Tools helps crews finish faster on site.",
      imageUrl: "https://cdn.example.com/a.png",
      projectStatus: "READY",
      businessName: "Acme Tools",
      offeringNames: ["Acme Tools"],
    });
    const fail = evaluateOnboardingPreviewQuality({
      generatedPostId: "2",
      headline: "A practical starting point for the people you serve",
      caption: "placeholder",
      imageUrl: null,
      businessName: "Acme Tools",
    });
    expect(pass.result).toBe("PASS");
    expect(canShowAsPremiumPreview([pass, pass, pass])).toBe(true);
    expect(canShowAsPremiumPreview([pass, pass, fail])).toBe(false);
    expect(canShowAsPremiumPreview([pass])).toBe(false);
  });

  it("selects a variety-locked free trio from the content plan", () => {
    const plan = buildPreviewContent({
      name: "Northwind Cafe",
      shortDescription: "Neighbourhood coffee and brunch",
      targetAudience: "local regulars",
      businessType: "HOSPITALITY",
      offerings: ["Flat white", "Brunch"],
      cta: "Book a table",
      includeLocked: true,
    });
    const free = plan.items.filter(
      (item) => item.accessState === "FREE_PREVIEW",
    );
    expect(free).toHaveLength(3);
    const trio = selectPremiumPreviewTrio(plan.items);
    expect(trio.selected.map((item) => item.premiumRole)).toEqual([
      "PRODUCT_SHOWCASE",
      "EDUCATIONAL_CAROUSEL",
      "PROMO_OR_PROOF",
    ]);
  });
});
