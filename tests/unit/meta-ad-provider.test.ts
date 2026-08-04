import { describe, expect, it } from "vitest";

import {
  buildApifyActorInput,
  DEFAULT_APIFY_META_ADS_ACTOR_ID,
} from "@/lib/creative-intelligence/meta-ad-provider";
import {
  buildMetaLibraryPageUrl,
  isKeywordLibrarySearchUrl,
  isMetaAdAcceptedForPage,
  isPageSpecificLibraryUrl,
  validateMetaAdAgainstApprovedPage,
} from "@/lib/creative-intelligence/meta-page";

describe("Apify Meta Ad provider input", () => {
  it("uses the recommended Apify actor id by default", () => {
    expect(DEFAULT_APIFY_META_ADS_ACTOR_ID).toBe(
      "curious_coder/facebook-ads-library-scraper",
    );
  });

  it("turns a resolved Meta page ID into an active page-specific Ad Library URL", () => {
    expect(
      buildApifyActorInput({
        pageId: "123456789",
        libraryUrl: "https://www.facebook.com/ads/library/?id=123456789",
        searchTerm: "Example competitor",
        country: "ALL",
        activeStatus: "ACTIVE",
        maxResults: 30,
      }),
    ).toEqual({
      urls: [
        {
          url: "https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=ALL&media_type=all&search_type=page&view_all_page_id=123456789",
        },
      ],
      limitPerSource: 30,
      scrapeAdDetails: true,
      "scrapePageAds.activeStatus": "active",
      "scrapePageAds.countryCode": "ALL",
      "scrapePageAds.period": "",
      "scrapePageAds.sortBy": "impressions_desc",
    });
  });

  it("prefers page ID over keyword search for monitoring", () => {
    const input = buildApifyActorInput({
      pageId: "415321941967000",
      searchTerm: "Aspire",
      country: "GB",
      maxResults: 30,
    });
    const url = input.urls[0]!.url;
    expect(url).toContain("search_type=page");
    expect(url).toContain("view_all_page_id=415321941967000");
    expect(url).not.toContain("keyword_unordered");
    expect(url).not.toContain("q=Aspire");
  });

  it("rejects broad keyword monitoring for competitors", () => {
    expect(() =>
      buildApifyActorInput({
        searchTerm: "Aspire",
        country: "GB",
        maxResults: 30,
        requireExactPage: true,
      }),
    ).toThrow(/verified Meta page ID/i);
  });

  it("rejects keyword Ad Library URLs for competitor monitoring", () => {
    expect(() =>
      buildApifyActorInput({
        libraryUrl:
          "https://www.facebook.com/ads/library/?active_status=all&ad_type=all&country=GB&media_type=all&search_type=keyword_unordered&q=Aspire",
        maxResults: 30,
        requireExactPage: true,
      }),
    ).toThrow(/keyword/i);
  });

  it("allows keyword search only for discovery", () => {
    expect(
      buildApifyActorInput({
        searchTerm: "Brand Forge",
        country: "gb",
        activeStatus: "ACTIVE",
        maxResults: 5,
        requireExactPage: false,
      }),
    ).toEqual({
      urls: [
        {
          url: "https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=GB&media_type=all&search_type=keyword_unordered&q=Brand+Forge",
        },
      ],
      limitPerSource: 5,
      scrapeAdDetails: true,
      "scrapePageAds.activeStatus": "active",
      "scrapePageAds.countryCode": "GB",
      "scrapePageAds.period": "",
      "scrapePageAds.sortBy": "impressions_desc",
    });
  });

  it("rejects an unresolvable source before making a provider request", () => {
    expect(() =>
      buildApifyActorInput({ maxResults: 30, requireExactPage: true }),
    ).toThrow(/verified Meta page ID/i);
  });
});

describe("Aspire regression — exact page monitoring", () => {
  const ASPIRE_PAGE_ID = "415321941967000";

  it("builds the canonical page-specific URL for Aspire", () => {
    const url = buildMetaLibraryPageUrl({
      pageId: ASPIRE_PAGE_ID,
      activeStatus: "active",
      countryCode: "ALL",
    });
    expect(url).toBe(
      "https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=ALL&media_type=all&search_type=page&view_all_page_id=415321941967000",
    );
    expect(isPageSpecificLibraryUrl(url)).toBe(true);
    expect(isKeywordLibrarySearchUrl(url)).toBe(false);
  });

  it("does not treat the broad Aspire keyword URL as page-specific", () => {
    const keywordUrl =
      "https://www.facebook.com/ads/library/?active_status=all&ad_type=all&country=GB&media_type=all&search_type=keyword_unordered&q=Aspire";
    expect(isKeywordLibrarySearchUrl(keywordUrl)).toBe(true);
    expect(isPageSpecificLibraryUrl(keywordUrl)).toBe(false);
  });

  it("accepts ads from Aspire's page and rejects unrelated advertisers", () => {
    const accepted = validateMetaAdAgainstApprovedPage({
      expectedPageId: ASPIRE_PAGE_ID,
      expectedPageName: "Aspire",
      advertiserPageId: ASPIRE_PAGE_ID,
      advertiserPageName: "Aspire",
      sourceUrl: buildMetaLibraryPageUrl({
        pageId: ASPIRE_PAGE_ID,
        activeStatus: "active",
        countryCode: "ALL",
      }),
    });
    expect(isMetaAdAcceptedForPage(accepted)).toBe(true);
    expect(accepted.exactPageIdMatch).toBe(true);

    const rejected = validateMetaAdAgainstApprovedPage({
      expectedPageId: ASPIRE_PAGE_ID,
      expectedPageName: "Aspire",
      advertiserPageId: "999999999999999",
      advertiserPageName: "Unrelated Brand",
      sourceUrl:
        "https://www.facebook.com/ads/library/?id=999999999999999",
    });
    expect(isMetaAdAcceptedForPage(rejected)).toBe(false);
    expect(rejected.exactPageIdMatch).toBe(false);
  });

  it("uses page search in the Apify actor input for Aspire monitoring", () => {
    const input = buildApifyActorInput({
      pageId: ASPIRE_PAGE_ID,
      searchTerm: "Aspire",
      country: "ALL",
      activeStatus: "ACTIVE",
      maxResults: 30,
      requireExactPage: true,
    });
    expect(input.urls[0]!.url).toContain("view_all_page_id=415321941967000");
    expect(input.urls[0]!.url).toContain("search_type=page");
    expect(input["scrapePageAds.activeStatus"]).toBe("active");
    expect(input["scrapePageAds.countryCode"]).toBe("ALL");
    expect(input.limitPerSource).toBe(30);
  });
});
