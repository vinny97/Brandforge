import { describe, expect, it } from "vitest";
import { normalizeOnboardingDomain } from "@/lib/onboarding/conversion/domain";
import {
  canShowAsPremiumPreview,
  evaluateOnboardingPreviewQuality,
} from "@/lib/onboarding/conversion/quality-gate";
import { customerCopyForPlannedIdeas } from "@/lib/onboarding/conversion/copy";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

describe("conversion onboarding foundation", () => {
  it("normalises domains safely", () => {
    expect(normalizeOnboardingDomain("https://www.Example.com/path").normalizedDomain).toBe(
      "example.com",
    );
    expect(normalizeOnboardingDomain("mybusiness.co.uk").websiteUrl).toBe(
      "https://mybusiness.co.uk/",
    );
    expect(() => normalizeOnboardingDomain("localhost")).toThrow();
    expect(() => normalizeOnboardingDomain("not a domain")).toThrow();
  });

  it("fails quality gate without media or with generic copy", () => {
    const missingMedia = evaluateOnboardingPreviewQuality({
      generatedPostId: "p0",
      headline: "Acme Tools for busy builders",
      caption: "See how Acme Tools helps site teams finish faster.",
      imageUrl: null,
      businessName: "Acme Tools",
      offeringNames: ["Acme Tools"],
    });
    expect(missingMedia.result).toBe("RETRY");
    expect(missingMedia.hasBrokenMedia).toBe(true);

    const weak = evaluateOnboardingPreviewQuality({
      generatedPostId: "p1",
      headline: "A practical starting point for the people you serve",
      caption: "Generic caption",
      imageUrl: null,
      businessName: "Acme Tools",
    });
    expect(["RETRY", "FAIL"]).toContain(weak.result);
    expect(weak.hasBrokenMedia).toBe(true);
    expect(weak.hasPlaceholderCopy).toBe(true);

    const strong = evaluateOnboardingPreviewQuality({
      generatedPostId: "p2",
      headline: "Acme Tools for busy builders",
      caption: "See how Acme Tools helps site teams finish faster.",
      imageUrl: "https://cdn.example.com/post.png",
      projectStatus: "READY",
      businessName: "Acme Tools",
      offeringNames: ["Acme Tools"],
    });
    expect(strong.result).toBe("PASS");
    expect(canShowAsPremiumPreview([strong, strong, strong])).toBe(true);
    expect(canShowAsPremiumPreview([strong, weak, strong])).toBe(false);
  });

  it("uses honest planned-ideas copy", () => {
    expect(customerCopyForPlannedIdeas(12, 0)).toContain("planned 12 more post ideas");
    expect(customerCopyForPlannedIdeas(20, 20)).toContain("ready to go");
  });

  it("ships migration and public quick-scan route", () => {
    const migration = readFileSync(
      resolve(
        process.cwd(),
        "supabase/migrations/202608040004_conversion_onboarding_foundation.sql",
      ),
      "utf8",
    );
    expect(migration).toContain("anonymous_onboarding_sessions");
    expect(migration).toContain("onboarding_planned_concepts");
    expect(migration).toContain("posting_frequency_preference");

    const route = readFileSync(
      resolve(process.cwd(), "app/api/onboarding/quick-scan/route.ts"),
      "utf8",
    );
    expect(route).toContain("createAnonymousQuickScan");
    expect(route).toContain("isConversionOnboardingV1Enabled");
  });
});
