import { describe, expect, it } from "vitest";
import { extractBusinessFacts } from "@/lib/business-research/extraction";

describe("business research extraction", () => {
  it("extracts bounded proposed offerings and location evidence", () => {
    expect(extractBusinessFacts([{ extracted_text: "Our menu includes espresso, cakes and sandwiches. We are based in Manchester." }])).toMatchObject({
      category: "Food and hospitality",
      products: ["espresso", "cakes", "sandwiches"],
      location: "Manchester",
    });
  });
});
