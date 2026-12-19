import { describe, expect, it } from "vitest";
import {
  buildPreviewContent,
  classifySeasonalHint,
} from "@/lib/onboarding/preview-content";

describe("classifySeasonalHint", () => {
  it("classifies each trigger family", () => {
    expect(
      classifySeasonalHint(
        "Upcoming fixture: Arsenal vs Chelsea (Premier League) on Sat 15:00 UTC — ideal for matchday table booking.",
      ),
    ).toBe("matchday");
    expect(
      classifySeasonalHint(
        "December festive season: feature verified Christmas/winter drinks (mulled wine).",
      ),
    ).toBe("festive");
    expect(classifySeasonalHint("Autumn season: cosy autumn specials.")).toBe(
      "autumn",
    );
    expect(
      classifySeasonalHint(
        "Warm forecast (26°C, sunny) on 2026-07-01: spotlight verified iced drinks.",
      ),
    ).toBe("weather-warm");
    expect(
      classifySeasonalHint(
        "Cold forecast (4°C, rain) on 2026-01-15: cosy indoor escape.",
      ),
    ).toBe("weather-cold");
    expect(classifySeasonalHint("Valentine's Day (2027-02-14)")).toBe("holiday");
    expect(classifySeasonalHint("Something else entirely")).toBe("generic");
  });
});

describe("buildPreviewContent seasonal hints", () => {
  const baseInput = {
    name: "The Cosy Corner",
    shortDescription: "Neighbourhood cafe and bar.",
    businessType: "hospitality",
    offerings: ["flat white", "hot chocolate"],
    cta: "Visit us",
    includeLocked: true,
  };

  it("adds curated seasonal concepts when hints are supplied", () => {
    const plan = buildPreviewContent({
      ...baseInput,
      seasonalHints: [
        "December festive season: pitch a Christmas-themed drink or festive limited-time special post.",
      ],
    });
    const seasonal = plan.items.filter(
      (item) => item.contentPillar === "Seasonal special",
    );
    expect(seasonal).toHaveLength(1);
    expect(seasonal[0]!.itemKey).toMatch(/promotion/);
    expect(seasonal[0]!.caption.toLowerCase()).toContain("festive");
    expect(seasonal[0]!.caption.length).toBeLessThanOrEqual(500);
    expect(seasonal[0]!.rationale).toContain("seasonal intelligence");
  });

  it("leaves the classic plan untouched without hints", () => {
    const plan = buildPreviewContent(baseInput);
    expect(
      plan.items.some((item) => item.contentPillar === "Seasonal special"),
    ).toBe(false);
  });

  it("caps seasonal concepts at two and frames copy as ideas or plans", () => {
    const plan = buildPreviewContent({
      ...baseInput,
      seasonalHints: [
        "December festive season: festive special.",
        "Autumn season: spiced special.",
        "Cold forecast (3°C) on 2026-01-05: cosy.",
      ],
    });
    const seasonal = plan.items.filter(
      (item) => item.contentPillar === "Seasonal special",
    );
    expect(seasonal).toHaveLength(2);
    for (const item of seasonal) {
      expect(item.caption).toMatch(/plan|idea/i);
    }
  });
});