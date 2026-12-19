import { describe, expect, it } from "vitest";
import {
  buildPreviewContent,
  HIGH_CLASSIFICATION_CONFIDENCE,
  inferBusinessModelFromProfile,
  previewBusinessType,
  previewBusinessTypeFromModel,
  rankPreviewItems,
  resolveBusinessModelForPreview,
} from "@/lib/onboarding/preview-content";
import {
  previewVisualVarietyForModel,
  softenPreviewSlot,
  softenPreviewVariety,
  formatRequiresVerifiedProof,
  safeFallbackFormatsFor,
} from "@/lib/onboarding/preview-visual-variety";
import { formatFallbacks } from "@/lib/creatives/strategy/format-policy";

describe("onboarding preview content", () => {
  it("uses one shared business model classifier for SaaS", () => {
    const model = inferBusinessModelFromProfile({
      name: "Pulseboard",
      industry: "SaaS",
      description: "A workspace for campaign teams to plan launches.",
    });
    expect(model).toBe("saas");
    expect(previewBusinessTypeFromModel(model)).toBe("SAAS");
    expect(
      previewBusinessType({
        industry: "SaaS",
        description: "A workspace for campaign teams to plan launches.",
      }),
    ).toBe("SAAS");
  });

  it("routes SaaS content and selects a varied free preview", () => {
    const plan = buildPreviewContent({
      name: "Pulseboard",
      industry: "SaaS",
      shortDescription: "A workspace for campaign teams to plan launches.",
      targetAudience: "lean marketing teams",
      offerings: ["Campaign workspace"],
      cta: "See the workspace",
    });
    const ranked = rankPreviewItems(plan.items);
    const free = ranked.filter((item) => item.accessState === "FREE_PREVIEW");

    expect(plan.businessType).toBe("SAAS");
    expect(plan.businessModel).toBe("saas");
    expect(ranked).toHaveLength(12);
    // Only three free rendered posts; the rest stay locked for upgrade.
    expect(free).toHaveLength(3);
    expect(new Set(free.map((item) => item.premiumRole)).size).toBe(3);
    expect(new Set(free.map((item) => item.creativeFormat)).size).toBe(3);
    // Two image posts plus the Hyperframes reel slot.
    expect(free.map((item) => item.format)).toEqual([
      "IMAGE_POST",
      "IMAGE_POST",
      "SHORT_REEL",
    ]);
    // SaaS free trio: screenshot + checklist + comparison (no AI invent).
    expect(free.map((item) => item.creativeFormat)).toEqual([
      "product_screenshot",
      "checklist",
      "comparison",
    ]);
    expect(free[2].templateKey).toBe("hyperframes-branded-reel");
    expect(free.every((item) => item.allowAiBackground === false)).toBe(true);
    expect(
      ranked.filter((item) => item.accessState === "LOCKED").length,
    ).toBeGreaterThanOrEqual(1);
  });

  it("ranks source-linked Firecrawl opportunities ahead of generic seeds", () => {
    const plan = buildPreviewContent({
      name: "Treat Street",
      industry: "Restaurant",
      shortDescription:
        "Treat Street is a dessert shop known for waffles and crepes.",
      offerings: ["Waffles", "Crepes"],
      cta: "View the menu",
      contentOpportunities: [
        {
          title: "Spotlight: Build Your Own Waffle",
          summary: "Choose a waffle base and add toppings from the menu.",
          opportunityType: "PRODUCT",
          sourceUrls: ["https://example.com/menu"],
          recommendedFormats: ["STATIC"],
          relevanceScore: 0.92,
          evidenceConfidence: 0.9,
        },
        {
          title: "Can I collect my order?",
          summary: "Orders can be collected from the Milton Keynes shop.",
          opportunityType: "FAQ",
          sourceUrls: ["https://example.com/faq"],
          recommendedFormats: ["CAROUSEL"],
          relevanceScore: 0.85,
          evidenceConfidence: 0.88,
        },
      ],
    });
    const free = plan.items.filter(
      (item) => item.accessState === "FREE_PREVIEW",
    );
    expect(free).toHaveLength(3);
    expect(free.map((item) => item.itemKey)).toEqual(
      expect.arrayContaining([
        expect.stringContaining("evidence-product"),
        expect.stringContaining("evidence-faq"),
      ]),
    );
    expect(free.flatMap((item) => item.sourceUrls ?? [])).toEqual(
      expect.arrayContaining([
        "https://example.com/menu",
        "https://example.com/faq",
      ]),
    );
  });

  it("gives the customer's selected offer priority among equally safe evidence", () => {
    const plan = buildPreviewContent({
      name: "Treat Street",
      industry: "Restaurant",
      offerings: ["Waffles", "Crepes"],
      primaryOffer: "Crepes",
      contentOpportunities: [
        {
          title: "Waffle menu",
          summary: "Choose waffles with toppings from the menu.",
          opportunityType: "PRODUCT",
          sourceUrls: ["https://example.com/menu"],
          recommendedFormats: ["STATIC"],
          relevanceScore: 0.9,
          evidenceConfidence: 0.9,
        },
        {
          title: "Crepe menu",
          summary: "Choose sweet and savoury crepes from the menu.",
          opportunityType: "PRODUCT",
          sourceUrls: ["https://example.com/menu"],
          recommendedFormats: ["STATIC"],
          relevanceScore: 0.9,
          evidenceConfidence: 0.9,
        },
      ],
    });

    const crepes = plan.items.find((item) => item.headline === "Crepe menu");
    const waffles = plan.items.find((item) => item.headline === "Waffle menu");
    expect(crepes?.previewScore).toBeGreaterThan(waffles?.previewScore ?? 0);
  });

  it("classifies local plumbing as local_service via shared model", () => {
    expect(
      inferBusinessModelFromProfile({
        industry: "Local plumbing service",
        description: "Emergency boiler repairs across the city.",
      }),
    ).toBe("local_service");
    expect(previewBusinessType({ industry: "Local plumbing service" })).toBe(
      "LOCAL_SERVICE",
    );
  });

  it.each(["Cafe", "Restaurant", "Bar", "Cocktail bar", "Coffee shop"])(
    "classifies %s as hospitality for the local-business preview route",
    (industry) => {
      expect(
        inferBusinessModelFromProfile({
          name: `Example ${industry}`,
          industry,
          description: `A local ${industry.toLowerCase()} with a menu and venue.`,
        }),
      ).toBe("hospitality");
    },
  );

  it("keeps free previews useful when locked content is disabled", () => {
    const plan = buildPreviewContent({
      name: "Pulseboard",
      industry: "SaaS",
      offerings: ["Campaign workspace"],
      includeLocked: false,
    });

    expect(plan.items).toHaveLength(3);
    expect(
      plan.items.every((item) => item.accessState === "FREE_PREVIEW"),
    ).toBe(true);
  });

  it("guarantees three distinct visual treatments per client type", () => {
    for (const model of [
      "saas",
      "ecommerce",
      "health_wellness",
      "local_service",
      "hospitality",
      "agency",
      "professional_service",
      "creator",
      "marketplace",
      "subscription",
      "other",
    ] as const) {
      const slots = previewVisualVarietyForModel(model);
      expect(slots).toHaveLength(3);
      expect(new Set(slots.map((slot) => slot.creativeFormat)).size).toBe(3);
      expect(new Set(slots.map((slot) => slot.role)).size).toBe(3);
    }

    const saas = previewVisualVarietyForModel("saas");
    expect(saas[0]?.creativeFormat).toBe("product_screenshot");
    expect(saas[0]?.allowAiBackground).toBe(false);
    expect(saas[1]?.postFormat).toBe("CAROUSEL");
    expect(saas[1]?.allowAiBackground).toBe(false);

    const salon = previewVisualVarietyForModel("health_wellness");
    expect(salon[0]?.preferRealAsset).toBe(true);
    expect(salon[1]?.postFormat).toBe("CAROUSEL");
    // Promo is offer/trust typography by default — not quote_proof without proof.
    expect(salon[2]?.creativeFormat).toBe("typography");
    expect(salon[2]?.allowAiBackground).toBe(false);

    const ecom = previewVisualVarietyForModel("ecommerce");
    expect(ecom[0]?.creativeFormat).toBe("asset_led");
    expect(ecom[1]?.creativeFormat).toBe("carousel_story");
  });

  it("unknown business type receives a sensible generic trio", () => {
    const slots = previewVisualVarietyForModel("other");
    expect(slots).toHaveLength(3);
    expect(slots.map((s) => s.creativeFormat)).toEqual([
      "asset_led",
      "process",
      "typography",
    ]);
    expect(slots.every((s) => s.allowAiBackground === false)).toBe(true);
    expect(slots[0]?.label).toMatch(/spotlight/i);
    expect(slots[1]?.label).toMatch(/process|educational/i);
    expect(slots[2]?.label).toMatch(/trust|benefit|story/i);
  });
});

describe("missing-asset soft fallbacks", () => {
  it("SaaS without screenshot falls back to workflow/feature card", () => {
    const saas = previewVisualVarietyForModel("saas", {
      hasScreenshot: false,
      hasAnyApprovedAsset: false,
    });
    expect(saas[0]?.creativeFormat).toBe("process");
    expect(saas[0]?.label).toMatch(/no screenshot/i);
    expect(saas[0]?.allowAiBackground).toBe(false);
    // Still three distinct formats.
    expect(new Set(saas.map((s) => s.creativeFormat)).size).toBe(3);
  });

  it("SaaS with screenshot keeps product_screenshot", () => {
    const saas = previewVisualVarietyForModel("saas", {
      hasScreenshot: true,
    });
    expect(saas[0]?.creativeFormat).toBe("product_screenshot");
  });

  it("salon without before-and-after falls back to service spotlight or benefit", () => {
    const withPhoto = previewVisualVarietyForModel("health_wellness", {
      hasBeforeAfter: false,
      hasProductOrServicePhoto: true,
      hasAnyApprovedAsset: true,
    });
    expect(withPhoto[0]?.creativeFormat).toBe("asset_led");
    expect(withPhoto[0]?.label).toMatch(/service spotlight/i);

    const noPhotos = previewVisualVarietyForModel("health_wellness", {
      hasBeforeAfter: false,
      hasProductOrServicePhoto: false,
      hasAnyApprovedAsset: false,
    });
    expect(noPhotos[0]?.creativeFormat).toBe("process");
    expect(noPhotos[0]?.label).toMatch(/no transformation/i);
  });

  it("ecommerce without product images falls back to benefit/brand story", () => {
    const slots = previewVisualVarietyForModel("ecommerce", {
      hasProductOrServicePhoto: false,
      hasAnyApprovedAsset: false,
    });
    expect(slots[0]?.creativeFormat).toBe("typography");
    expect(slots[0]?.label).toMatch(/no product/i);
    expect(slots[1]?.creativeFormat).toBe("checklist");
    expect(slots[1]?.label).toMatch(/no product/i);
  });

  it("local service without job photos falls back to process/trust", () => {
    const slots = previewVisualVarietyForModel("local_service", {
      hasProductOrServicePhoto: false,
      hasAnyApprovedAsset: false,
      hasVerifiedTestimonial: false,
    });
    expect(slots[0]?.creativeFormat).toBe("typography");
    expect(slots[0]?.preferRealAsset).toBe(false);
    expect(slots[2]?.creativeFormat).not.toBe("quote_proof");
  });

  it("safe fallback chains never include inventable formats first", () => {
    expect(safeFallbackFormatsFor("product_screenshot")).toContain("process");
    expect(safeFallbackFormatsFor("quote_proof")).toEqual(
      expect.arrayContaining(["typography", "process"]),
    );
    expect(safeFallbackFormatsFor("before_after")).toContain("process");
    // Production formatFallbacks also reach evidence-free formats.
    expect(formatFallbacks.product_screenshot).toContain("process");
    expect(formatFallbacks.quote_proof[0]).toBe("typography");
  });
});

describe("real testimonial enforcement", () => {
  it("never uses quote_proof without verified testimonial", () => {
    const slot = softenPreviewSlot(
      {
        role: "PROMO_OR_PROOF",
        creativeFormat: "quote_proof",
        postFormat: "IMAGE_POST",
        narrativeType: "offer_or_testimonial",
        hookStyle: "trust",
        ctaType: "book",
        preferRealAsset: false,
        allowAiBackground: false,
        label: "Offer or testimonial",
      },
      { hasVerifiedTestimonial: false },
    );
    expect(slot.creativeFormat).toBe("typography");
    expect(slot.label).toMatch(/no verified testimonial/i);
    expect(formatRequiresVerifiedProof("quote_proof")).toBe(true);
    expect(formatRequiresVerifiedProof("typography")).toBe(false);
  });

  it("upgrades promo typography to quote_proof only with verified proof", () => {
    const salon = previewVisualVarietyForModel("health_wellness", {
      hasVerifiedTestimonial: true,
    });
    expect(salon[2]?.creativeFormat).toBe("quote_proof");
    expect(salon[2]?.label).toMatch(/verified testimonial/i);
  });

  it("salon without testimonial stays offer/trust (never quote_proof)", () => {
    const salon = previewVisualVarietyForModel("health_wellness", {
      hasBeforeAfter: true,
      hasProductOrServicePhoto: true,
      hasAnyApprovedAsset: true,
      hasVerifiedTestimonial: false,
    });
    expect(salon[2]?.creativeFormat).toBe("typography");
    expect(salon.map((s) => s.creativeFormat)).not.toContain("quote_proof");
  });
});

describe("classification confidence", () => {
  it("uses confirmed classification first", () => {
    expect(
      resolveBusinessModelForPreview({
        industry: "Plumbing",
        description: "Emergency boiler repairs",
        storedModel: "saas",
        storedConfidence: 0.3,
        customerConfirmed: true,
      }),
    ).toBe("saas");
  });

  it("uses high-confidence stored classification second", () => {
    expect(
      resolveBusinessModelForPreview({
        industry: "Plumbing",
        description: "Emergency boiler repairs",
        storedModel: "ecommerce",
        storedConfidence: HIGH_CLASSIFICATION_CONFIDENCE,
        customerConfirmed: false,
      }),
    ).toBe("ecommerce");
  });

  it("derives from latest profile when stored confidence is low", () => {
    expect(
      resolveBusinessModelForPreview({
        industry: "Local plumbing service",
        description: "Emergency boiler repairs across the city.",
        storedModel: "saas",
        storedConfidence: 0.35,
        customerConfirmed: false,
      }),
    ).toBe("local_service");
  });

  it("derives from profile when no stored classification", () => {
    expect(
      resolveBusinessModelForPreview({
        industry: "SaaS",
        description: "Campaign planning workspace for marketing teams",
      }),
    ).toBe("saas");
  });
});

describe("soft variety uniqueness", () => {
  it("keeps three unique format families after soft fallbacks", () => {
    const slots = softenPreviewVariety(previewVisualVarietyForModel("saas"), {
      hasScreenshot: false,
      hasAnyApprovedAsset: false,
    });
    expect(slots).toHaveLength(3);
    expect(new Set(slots.map((s) => s.creativeFormat)).size).toBe(3);
    expect(new Set(slots.map((s) => s.role)).size).toBe(3);
  });
});
