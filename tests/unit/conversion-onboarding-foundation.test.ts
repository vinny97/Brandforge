import { describe, expect, it } from "vitest";
import { normalizeOnboardingDomain } from "@/lib/onboarding/conversion/domain";
import {
  canShowAsPremiumPreview,
  evaluateOnboardingPreviewQuality,
} from "@/lib/onboarding/conversion/quality-gate";
import { customerCopyForPlannedIdeas } from "@/lib/onboarding/conversion/copy";
import {
  expandToPlannedConceptCount,
  selectPremiumPreviewTrio,
} from "@/lib/onboarding/conversion/first-week-strategy";
import { buildPreviewContent } from "@/lib/onboarding/preview-content";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

describe("conversion onboarding foundation", () => {
  it("normalises domains safely", () => {
    expect(
      normalizeOnboardingDomain("https://www.Example.com/path")
        .normalizedDomain,
    ).toBe("example.com");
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
    expect(canShowAsPremiumPreview([strong, strong, weak])).toBe(false);
    expect(canShowAsPremiumPreview([strong])).toBe(false);
  });

  it("uses honest planned-ideas copy", () => {
    expect(customerCopyForPlannedIdeas(12, 0)).toContain(
      "planned 12 more post ideas",
    );
    expect(customerCopyForPlannedIdeas(20, 20)).toContain("ready to go");
  });

  it("selects three variety-locked free roles from scored candidates", () => {
    const plan = buildPreviewContent({
      name: "Acme Tools",
      shortDescription: "Tools for builders",
      targetAudience: "site managers",
      businessType: "LOCAL_SERVICE",
      offerings: ["Scaffold hire"],
      cta: "Get a quote",
      includeLocked: true,
    });
    expect(plan.items.length).toBeGreaterThanOrEqual(8);
    const free = plan.items.filter(
      (item) => item.accessState === "FREE_PREVIEW",
    );
    expect(free).toHaveLength(3);
    const templates = new Set(free.map((item) => item.templateKey));
    expect(templates.size).toBe(3);

    const duo = selectPremiumPreviewTrio(plan.items);
    expect(duo.selected).toHaveLength(3);
    expect(duo.selectionReasons.length).toBe(3);
    expect(
      plan.items.filter((item) => item.accessState === "LOCKED").length,
    ).toBeGreaterThanOrEqual(1);

    const expanded = expandToPlannedConceptCount(plan.items, 20);
    expect(expanded).toHaveLength(20);
  });

  it("ships Phase H claim prefill on workspace onboarding", () => {
    const onboarding = readFileSync(
      resolve(process.cwd(), "app/app/onboarding/page.tsx"),
      "utf8",
    );
    expect(onboarding).toContain("claimPrefill");
    expect(onboarding).toContain("getAnonymousSessionByClaimToken");
    expect(onboarding).toContain("Website scan loaded");

    const domainEntry = readFileSync(
      resolve(
        process.cwd(),
        "components/marketing/domain-onboarding-entry.tsx",
      ),
      "utf8",
    );
    expect(domainEntry).toContain("Already have an account? Sign in");
    expect(domainEntry).toContain("/login?onboardingClaim=");
  });

  it("ships Phase F claim handoff through signup/login", () => {
    const claimPath = readFileSync(
      resolve(process.cwd(), "lib/onboarding/conversion/claim-path.ts"),
      "utf8",
    );
    expect(claimPath).toContain("buildOnboardingClaimNextPath");

    const signup = readFileSync(
      resolve(process.cwd(), "app/signup/page.tsx"),
      "utf8",
    );
    expect(signup).toContain("onboardingClaim");
    expect(signup).toContain("Your website scan is ready to save");

    const login = readFileSync(
      resolve(process.cwd(), "app/login/page.tsx"),
      "utf8",
    );
    expect(login).toContain("onboardingClaim");

    const authForm = readFileSync(
      resolve(process.cwd(), "components/brandforge/auth-form.tsx"),
      "utf8",
    );
    expect(authForm).toContain("brandforge_onboarding_claim");

    const unlock = readFileSync(
      resolve(process.cwd(), "lib/onboarding/preview-service.ts"),
      "utf8",
    );
    expect(unlock).toContain("CONTENT_UNLOCKED");
  });

  it("ships Phase E competitors flow and workspace allowlist", () => {
    const features = readFileSync(
      resolve(process.cwd(), "lib/config/features.ts"),
      "utf8",
    );
    expect(features).toContain("isConversionOnboardingEnabledForWorkspace");
    expect(features).toContain("CONVERSION_ONBOARDING_WORKSPACE_ALLOWLIST");

    const prefs = readFileSync(
      resolve(process.cwd(), "app/actions/onboarding-preferences.ts"),
      "utf8",
    );
    // Preview generation remains background work, but checkout is only revealed
    // after both free creatives pass the finishing quality gate.
    expect(prefs).toContain("GENERATING_PREVIEW_POSTS");
    expect(prefs).toContain('step: "creating"');

    const ci = readFileSync(
      resolve(process.cwd(), "app/actions/creative-intelligence.ts"),
      "utf8",
    );
    expect(ci).toContain('step: "creating"');
    expect(ci).toContain("COMPETITORS_CONFIRMED");

    const policy = readFileSync(
      resolve(
        process.cwd(),
        "lib/onboarding/conversion/free-preview-policy.ts",
      ),
      "utf8",
    );
    expect(policy).toContain("FREE_PREVIEW_RENDER_COUNT = 3");
    expect(policy).toContain("LOCKED_PLAN_PLUS_COUNT = 20");
    expect(policy).toContain("LOCKED_PLAN_VISIBLE_COUNT = 8");
  });

  it("ships Phase D pattern cues and funnel analytics", () => {
    const patterns = readFileSync(
      resolve(process.cwd(), "lib/onboarding/conversion/pattern-context.ts"),
      "utf8",
    );
    expect(patterns).toContain("loadOnboardingPatternCues");
    expect(patterns).toContain("Do not copy competitor ads");

    const analytics = readFileSync(
      resolve(process.cwd(), "lib/onboarding/conversion/analytics.ts"),
      "utf8",
    );
    expect(analytics).toContain("conversion.preview_ready");
    expect(analytics).toContain("conversion.upgrade_cta_clicked");

    const materialize = readFileSync(
      resolve(process.cwd(), "lib/onboarding/preview-service.ts"),
      "utf8",
    );
    expect(materialize).toContain("patternCuesToInstructions");
    expect(materialize).toContain("preview_patterns_attached");
  });

  it("ships Phase C activation and admin surfaces", () => {
    const upgrade = readFileSync(
      resolve(process.cwd(), "components/onboarding/upgrade-moment.tsx"),
      "utf8",
    );
    expect(upgrade).toContain("Connect your channels once");
    expect(upgrade).toContain("Unlock your content plan");
    expect(upgrade).toContain("full content plan");

    const activation = readFileSync(
      resolve(process.cwd(), "lib/onboarding/conversion/activation.ts"),
      "utf8",
    );
    expect(activation).toContain("seedOnboardingActivationCalendar");
    expect(activation).toContain("NEEDS_APPROVAL");

    const adminPage = readFileSync(
      resolve(process.cwd(), "app/internal/conversion-onboarding/page.tsx"),
      "utf8",
    );
    expect(adminPage).toContain("anonymous_onboarding_sessions");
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
