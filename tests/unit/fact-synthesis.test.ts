import { describe, expect, it } from "vitest";
import { scoreOfferingCandidate, rankOfferingCandidates } from "@/lib/business-research/score-offering-candidate";
import { buildBusinessEvidencePack } from "@/lib/business-research/business-facts";
import {
  confidenceLevel,
  synthesizeBusinessProfileFromEvidence,
} from "@/lib/business-research/fact-synthesis";

describe("scoreOfferingCandidate", () => {
  it("rejects section chrome across industries", () => {
    for (const junk of [
      "From the Café",
      "Our Solutions",
      "What we do",
      "Welcome to Acme",
      "How it works",
      "Get started",
    ]) {
      expect(scoreOfferingCandidate(junk).accept).toBe(false);
    }
  });

  it("accepts leaf items with price context", () => {
    const scored = scoreOfferingCandidate("Flat White", {
      nearPrice: true,
      isLeafItem: true,
      pageType: "menu",
    });
    expect(scored.accept).toBe(true);
    expect(scored.score).toBeGreaterThanOrEqual(0.55);
  });

  it("ranks real items above chrome", () => {
    const ranked = rankOfferingCandidates(
      ["Our Solutions", "Campaign analytics", "From the Kitchen"],
      { isLeafItem: true, pageType: "service" },
    );
    expect(ranked.find((r) => r.name === "Campaign analytics")?.accept).toBe(
      true,
    );
    expect(ranked.find((r) => r.name === "Our Solutions")?.accept).toBe(false);
  });
});

describe("buildBusinessEvidencePack", () => {
  it("extracts menu leaves not section headers from multi-page markdown", () => {
    const pack = buildBusinessEvidencePack({
      businessName: "Hide and Seek Cafe Bar",
      industry: "Coffee Shop",
      sources: [
        {
          source_url: "https://example.com/",
          source_title: "Hide and Seek",
          extracted_text: `
## The Menu
### From the Café
Coffee shop Milton Keynes
#### Flat White
3.8
#### Latté
3.9
### From the Kitchen
#### Freshly Baked Croissant
2.4
`,
          metadata: {
            description:
              "Hide & Seek Café Bar serves specialty coffee, brunch and cocktails in Milton Keynes.",
          },
        },
        {
          source_url: "https://example.com/about",
          source_title: "About",
          extracted_text:
            "Hide & Seek was built to bring people together over exceptional locally roasted coffee and a space that feels like home.",
        },
      ],
    });

    expect(pack.acceptedOfferings.join(" ")).toMatch(/flat white/i);
    expect(pack.acceptedOfferings.join(" ")).toMatch(/croissant/i);
    expect(
      pack.acceptedOfferings.some((name) => /from the/i.test(name)),
    ).toBe(false);
    expect(pack.aboutSnippets.length).toBeGreaterThan(0);
    expect(pack.pageCount).toBe(2);
  });
});

describe("synthesizeBusinessProfileFromEvidence", () => {
  it("builds a factual description from accepted offerings when AI is unavailable", async () => {
    const pack = buildBusinessEvidencePack({
      businessName: "Hide and Seek Cafe Bar",
      industry: "Coffee Shop",
      sources: [
        {
          source_url: "https://example.com/",
          extracted_text: `
### From the Café
#### Flat White
3.8
#### Cappuccino
3.8
#### Freshly Baked Croissant
2.4
`,
        },
      ],
    });

    const profile = await synthesizeBusinessProfileFromEvidence(pack);
    expect(profile.offerings.some((o) => /flat white/i.test(o))).toBe(true);
    expect(profile.offerings.some((o) => /from the/i.test(o))).toBe(false);
    if (profile.description) {
      expect(profile.description).not.toMatch(/from the café/i);
      expect(profile.description.toLowerCase()).toMatch(
        /flat white|cappuccino|croissant|coffee/i,
      );
    }
    expect(["HIGH", "MEDIUM", "LOW"]).toContain(
      confidenceLevel(profile.confidence),
    );
  });
});
