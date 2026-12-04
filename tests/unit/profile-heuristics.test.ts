import { describe, expect, it } from "vitest";
import {
  audienceCluesFromText,
  chooseTargetAudience,
  conciseIndustry,
  extractProminentColours,
  oneLineSummary,
  selectCallsToAction,
} from "../../lib/websites/profile-heuristics";

describe("website profile heuristics", () => {
  it("keeps industry categorical instead of copying a headline", () => {
    expect(
      conciseIndustry(
        "Run creator campaigns from discovery to content in one place",
        "Influocial is a creator campaign platform for ecommerce brands.",
      ),
    ).toBe("Influencer marketing software");
  });

  it("rejects a short marketing slogan as a category", () => {
    expect(
      conciseIndustry(
        "Opulence in the heart of Milton Keynes",
        "Fourteen is a destination skyline bar and restaurant.",
      ),
    ).toBe("Hospitality");
  });

  it("turns a long meta description into a one-line summary", () => {
    const summary = oneLineSummary(
      "Influocial helps ecommerce brands launch creator campaigns, find creators, review proposals, and organise approved content without spreadsheets or agency overhead.",
    );
    expect(summary?.length).toBeLessThanOrEqual(160);
    expect(summary).not.toContain("\n");
  });

  it("extracts a real audience rather than repeating the description", () => {
    const clues = audienceCluesFromText([
      "Influocial is built for ecommerce and DTC brands running influencer or creator campaigns and needing a cleaner workflow.",
    ]);
    expect(chooseTargetAudience([], clues)).toBe(
      "ecommerce and DTC brands running influencer or creator campaigns and needing a cleaner workflow",
    );
  });

  it("rejects long navigation descriptions as calls to action", () => {
    expect(
      selectCallsToAction([
        "Shopify brands Launch creator campaigns tied to products and drops.",
        "Get started free",
        "See how it works",
      ]),
    ).toEqual(["Get started free", "See how it works"]);
  });

  it("prioritises named website design tokens", () => {
    const styles = `
      :root {
        --color-primary-50: #f4f2fe;
        --color-primary-500: #864ffe;
        --color-secondary: #1a1a1c;
        --color-accent: #fcfcfc;
      }
      .demo { color: #6f4e37; }
    `;
    expect(extractProminentColours(styles).slice(0, 3)).toEqual([
      "#864FFE",
      "#1A1A1C",
      "#FCFCFC",
    ]);
  });
});
