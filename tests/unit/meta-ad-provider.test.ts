import { describe, expect, it } from "vitest";

import { buildApifyActorInput } from "@/lib/creative-intelligence/meta-ad-provider";

describe("Apify Meta Ad provider input", () => {
  it("prioritises a resolved Meta page ID over less precise identifiers", () => {
    expect(
      buildApifyActorInput({
        pageId: "123456789",
        libraryUrl: "https://www.facebook.com/ads/library/?id=123456789",
        searchTerm: "Example competitor",
        country: "GB",
        maxResults: 50,
      }),
    ).toMatchObject({
      searchTerms: ["123456789"],
      country: "GB",
      activeStatus: "ALL",
      mediaTypes: ["IMAGE", "CAROUSEL"],
      maxResults: 50,
    });
  });

  it("rejects an unresolvable source before making a provider request", () => {
    expect(() => buildApifyActorInput({ maxResults: 50 })).toThrow(
      "A Meta page, library URL or search term is required.",
    );
  });
});
