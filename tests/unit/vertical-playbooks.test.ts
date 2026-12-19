import { describe, expect, it } from "vitest";
import { dissectBusiness } from "@/lib/ideas/business-dissection";
import {
  buildAdaptiveIdeasContext,
  buildSeasonalAndWeatherTriggers,
} from "@/lib/ideas/adaptive-context";

function dissect(input: {
  name: string;
  description?: string;
  industry?: string;
}) {
  return dissectBusiness({
    brand: {
      name: input.name,
      industry: input.industry ?? null,
      shortDescription: input.description ?? null,
      detailedDescription: null,
      websiteUrl: null,
      countryCode: "GB",
    },
  });
}

describe("vertical playbook detection", () => {
  it("detects a hair and beauty salon", () => {
    const dissection = dissect({
      name: "Glow Hair Studio",
      description: "Hair salon offering cuts, colour and nails.",
    });
    expect(dissection.venueArchetype).toBe("salon_beauty");
    expect(dissection.isHospitality).toBe(false);
  });

  it("detects a clothing boutique", () => {
    const dissection = dissect({
      name: "Thread & Co",
      description: "Independent clothing boutique with new arrivals weekly.",
    });
    expect(dissection.venueArchetype).toBe("retail_fashion");
  });

  it("detects an electronics store", () => {
    const dissection = dissect({
      name: "Volt Electronics",
      description: "Consumer electronics store: phones, laptops and accessories.",
    });
    expect(dissection.venueArchetype).toBe("electronics");
  });

  it("detects a fitness studio", () => {
    const dissection = dissect({
      name: "Momentum Fitness",
      description: "Gym and yoga studio with personal training.",
    });
    expect(dissection.venueArchetype).toBe("fitness_wellness");
  });

  it("keeps hospitality precedence over vertical keywords", () => {
    const dissection = dissect({
      name: "The Sports Bar",
      description:
        "Sports bar with big screens, Premier League coverage and craft beer.",
    });
    expect(dissection.venueArchetype).toBe("sports_bar");
    expect(dissection.isSportsVenue).toBe(true);
  });

  it("falls back to non_hospitality for unrelated businesses", () => {
    const dissection = dissect({
      name: "Accounting Partners",
      description: "Tax advisors and bookkeeping for local firms.",
    });
    expect(dissection.venueArchetype).toBe("non_hospitality");
  });
});

describe("vertical seasonal triggers", () => {
  it("produces festive beauty content in December", () => {
    const dissection = dissect({
      name: "Glow",
      description: "Hair salon and beauty studio.",
    });
    const triggers = buildSeasonalAndWeatherTriggers({
      dissection,
      signals: [],
      now: new Date("2026-12-15T10:00:00Z"),
    });
    const joined = triggers.seasonalTriggers.join(" ");
    expect(joined).toMatch(/festive beauty/i);
    expect(joined).toMatch(/salon rhythm/i);
  });

  it("produces resolve-season content for fitness in January", () => {
    const dissection = dissect({
      name: "Momentum",
      description: "Gym and fitness studio.",
    });
    const triggers = buildSeasonalAndWeatherTriggers({
      dissection,
      signals: [],
      now: new Date("2027-01-05T10:00:00Z"),
    });
    expect(triggers.seasonalTriggers.join(" ")).toMatch(/resolve season/i);
  });

  it("produces fashion gift-guide content in December", () => {
    const dissection = dissect({
      name: "Thread",
      description: "Clothing boutique and fashion store.",
    });
    const triggers = buildSeasonalAndWeatherTriggers({
      dissection,
      signals: [],
      now: new Date("2026-12-01T10:00:00Z"),
    });
    expect(triggers.seasonalTriggers.join(" ")).toMatch(/gift guide/i);
  });

  it("adds vertical grounding rules to the adaptive context", () => {
    const dissection = dissect({
      name: "Thread",
      description: "Clothing boutique.",
    });
    const context = buildAdaptiveIdeasContext({
      dissection,
      signals: [],
      now: new Date("2026-12-01T10:00:00Z"),
    });
    expect(context.groundingRules.join(" ")).toMatch(
      /verifiably carries/i,
    );
  });
});