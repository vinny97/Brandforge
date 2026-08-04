import { describe, expect, it } from "vitest";

import { buildApifyActorInput } from "@/lib/creative-intelligence/meta-ad-provider";

describe("Apify Meta Ad provider input", () => {
  it("turns a resolved Meta page ID into the actor's required page URL input", () => {
    expect(
      buildApifyActorInput({
        pageId: "123456789",
        libraryUrl: "https://www.facebook.com/ads/library/?id=123456789",
        searchTerm: "Example competitor",
        country: "GB",
        maxResults: 50,
      }),
    ).toEqual({
      urls: [{ url: "https://www.facebook.com/profile.php?id=123456789" }],
      limitPerSource: 50,
      scrapeAdDetails: true,
      "scrapePageAds.activeStatus": "all",
      "scrapePageAds.countryCode": "GB",
    });
  });

  it("keeps a supplied Ad Library URL intact", () => {
    expect(
      buildApifyActorInput({
        libraryUrl:
          "https://www.facebook.com/ads/library/?active_status=all&q=competitor",
        maxResults: 3,
      }),
    ).toMatchObject({
      urls: [
        {
          url: "https://www.facebook.com/ads/library/?active_status=all&q=competitor",
        },
      ],
      limitPerSource: 3,
    });
  });

  it("turns a keyword into a public Ad Library search URL", () => {
    expect(
      buildApifyActorInput({
        searchTerm: "Brand Forge",
        country: "gb",
        activeStatus: "ACTIVE",
        maxResults: 5,
      }),
    ).toEqual({
      urls: [
        {
          url: "https://www.facebook.com/ads/library/?active_status=all&ad_type=all&country=GB&media_type=all&search_type=keyword_unordered&q=Brand+Forge",
        },
      ],
      limitPerSource: 5,
      scrapeAdDetails: true,
      "scrapePageAds.activeStatus": "active",
      "scrapePageAds.countryCode": "GB",
    });
  });

  it("rejects an unresolvable source before making a provider request", () => {
    expect(() => buildApifyActorInput({ maxResults: 50 })).toThrow(
      "A Meta page, library URL or search term is required.",
    );
  });
});
