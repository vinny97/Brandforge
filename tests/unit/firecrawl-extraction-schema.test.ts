import { describe, expect, it } from "vitest";
import {
  firecrawlBusinessJsonFormat,
  normaliseFirecrawlBusinessExtraction,
} from "@/lib/business-research/firecrawl-extraction-schema";

describe("Firecrawl business extraction schema", () => {
  it("builds a json format payload with schema and evidence-only prompt", () => {
    const format = firecrawlBusinessJsonFormat();
    expect(format.type).toBe("json");
    expect(format.schema).toMatchObject({ type: "object" });
    expect(format.prompt).toMatch(/only facts/i);
    expect(format.prompt).toMatch(/do not invent/i);
  });

  it("normalises Firecrawl json into named products and description evidence", () => {
    const normalised = normaliseFirecrawlBusinessExtraction({
      business_name: "Vidrate",
      business_description_evidence: [
        "Convenient flavoured hydration drinks for busy people.",
      ],
      products: [
        { name: "Mango & Passionfruit", description: "Electrolyte sachets" },
        "Raspberry Lemonade",
      ],
      services: [],
      features: ["On-the-go format"],
      target_customers: ["Gym goers", "everyone"],
      locations: ["UK"],
      key_differentiators: ["No added sugar"],
      claims: ["Source of electrolytes"],
      social_profiles: {
        instagram: "https://instagram.com/vidrate",
        facebook: "not-a-url",
      },
    });

    expect(normalised).not.toBeNull();
    expect(normalised?.business_name).toBe("Vidrate");
    expect(normalised?.products).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: "Mango & Passionfruit" }),
        expect.objectContaining({ name: "Raspberry Lemonade" }),
      ]),
    );
    expect(normalised?.business_description_evidence?.[0]).toMatch(/hydration/i);
    expect(normalised?.social_profiles?.instagram).toBe(
      "https://instagram.com/vidrate",
    );
    expect(normalised?.social_profiles?.facebook).toBeUndefined();
  });

  it("returns null when extraction is empty", () => {
    expect(normaliseFirecrawlBusinessExtraction({})).toBeNull();
    expect(normaliseFirecrawlBusinessExtraction(null)).toBeNull();
    expect(normaliseFirecrawlBusinessExtraction("nope")).toBeNull();
  });
});
