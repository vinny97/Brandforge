import { describe, expect, it } from "vitest";
import { createCreativeProvenance } from "@/lib/creatives/provenance";
import { syncRendrKitTemplateCache } from "@/lib/templates/rendrkit-cache";
import {
  renderRankedTemplates,
  resolveTemplate,
} from "@/lib/templates/unified-template-resolver";
import type { UnifiedTemplate } from "@/lib/templates/unified-registry";

function template(overrides: Partial<UnifiedTemplate> = {}): UnifiedTemplate {
  return {
    id: "internal-proof",
    provider: "INTERNAL",
    templateFamily: "BEFORE_AFTER_PROOF",
    creativeContext: "ORGANIC_SOCIAL",
    businessTypes: ["LOCAL_SERVICE"],
    contentPurposes: ["before_after"],
    marketingGoals: ["trust"],
    supportedPlatforms: ["INSTAGRAM"],
    requiredSlots: ["hero_image", "before_image", "after_image"],
    optionalSlots: [],
    textCapacity: { headline: 50 },
    qualityScore: 0.9,
    organicSuitabilityScore: 0.9,
    status: "APPROVED",
    ...overrides,
  };
}
const request = () => ({
  businessType: "LOCAL_SERVICE" as const,
  platform: "INSTAGRAM",
  contentPurpose: "before_after",
  marketingGoal: "trust",
  creativeContext: "ORGANIC_SOCIAL" as const,
  presentationStrategy: "BEFORE_AFTER" as const,
  resolvedAssets: {
    hero_image: { resolverScore: 0.9 },
    before_image: { resolverScore: 0.9 },
    after_image: { resolverScore: 0.9 },
  },
  textRequirements: { headline: 30 },
});

describe("unified template resolver", () => {
  it("selects INTERNAL when it scores higher", () => {
    const internal = template();
    const rendrkit = template({
      id: "rk",
      provider: "RENDRKIT",
      qualityScore: 0.5,
      organicSuitabilityScore: 0.5,
    });
    expect(
      resolveTemplate([rendrkit, internal], request()).selected?.template
        .provider,
    ).toBe("INTERNAL");
  });
  it("selects RendrKit when it scores higher", () => {
    const internal = template({
      qualityScore: 0.2,
      organicSuitabilityScore: 0.2,
    });
    const rendrkit = template({
      id: "rk",
      provider: "RENDRKIT",
      qualityScore: 1,
      organicSuitabilityScore: 1,
    });
    expect(
      resolveTemplate([internal, rendrkit], request()).selected?.template
        .provider,
    ).toBe("RENDRKIT");
  });
  it("removes candidates with missing or semantically incompatible slots", () => {
    const bad = template({ requiredSlots: ["app_screenshot"] });
    expect(
      resolveTemplate([bad], request()).ranked[0]?.rejectionReason,
    ).toContain("MISSING_REQUIRED_SLOT");
  });
  it("rejects copy beyond the defined capacity", () => {
    expect(
      resolveTemplate([template()], {
        ...request(),
        textRequirements: { headline: 51 },
      }).ranked[0]?.rejectionReason,
    ).toBe("TEXT_CAPACITY_EXCEEDED");
  });
  it("applies recent template and provider diversity penalties", () => {
    const internal = template();
    const rendrkit = template({
      id: "rk",
      provider: "RENDRKIT",
      qualityScore: 0.88,
    });
    expect(
      resolveTemplate([internal, rendrkit], {
        ...request(),
        recentHistory: { templateIds: [internal.id], providers: ["INTERNAL"] },
      }).selected?.template.id,
    ).toBe("rk");
  });
  it.each(["RENDRKIT", "INTERNAL"] as const)(
    "falls through after top %s renderer fails",
    async (provider) => {
      const first = template({ id: "first", provider, qualityScore: 1 });
      const second = template({
        id: "second",
        provider: provider === "INTERNAL" ? "RENDRKIT" : "INTERNAL",
        qualityScore: 0.7,
      });
      const ranked = resolveTemplate([first, second], request()).ranked;
      const result = await renderRankedTemplates({
        candidates: ranked,
        render: async (item) => {
          if (item.id === "first") throw new Error("provider failed");
          return item.id;
        },
      });
      expect(result.result).toBe("second");
      expect(result.failures).toHaveLength(1);
    },
  );
  it("can be placed into the shared provenance contract", () => {
    const winning = resolveTemplate([template()], request()).selected!;
    expect(
      createCreativeProvenance({
        presentationStrategy: "BEFORE_AFTER",
        templateProvider: winning.template.provider,
        templateId: winning.template.id,
        resolverScore: winning.score,
        aiUsed: false,
      }),
    ).toMatchObject({
      templateProvider: "INTERNAL",
      templateId: "internal-proof",
    });
  });
  it("imports RendrKit discoveries as DRAFT rather than approving them", async () => {
    let cached: unknown[] = [];
    const templates = await syncRendrKitTemplateCache({
      apiKey: "test",
      cache: {
        get: async () => [],
        put: async (value) => {
          cached = value;
        },
      },
      fetcher: async () =>
        new Response(
          JSON.stringify({
            templates: [
              {
                id: "carousel-1",
                category: "social",
                slots: [{ name: "heading", required: true }],
              },
            ],
          }),
          { status: 200 },
        ),
    });
    expect(templates[0]).toMatchObject({
      provider: "RENDRKIT",
      providerTemplateId: "carousel-1",
      status: "DRAFT",
    });
    expect(cached).toHaveLength(1);
  });
});
