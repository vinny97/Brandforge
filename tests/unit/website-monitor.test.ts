import { describe, expect, it } from "vitest";
import {
  classifyMonitorPageEvent,
  eventDedupeKey,
} from "@/lib/business-research/website-monitor/change-classifier";
import {
  defaultWebsiteMonitorGoal,
  selectMonitoredPageUrls,
} from "@/lib/business-research/website-monitor/page-selection";
import { validateMonitorWebhookAuth } from "@/lib/business-research/website-monitor/service";

describe("website monitor page selection", () => {
  it("always includes homepage and prioritises high-value paths", () => {
    const selected = selectMonitoredPageUrls({
      homepageUrl: "https://example.com/",
      candidateUrls: [
        "https://example.com/pricing",
        "https://example.com/privacy",
        "https://example.com/products/kit",
        "https://example.com/login",
        "https://other.com/pricing",
        "https://example.com/services",
        "https://example.com/blog/hello",
      ],
      maxExtra: 4,
    });
    expect(selected.urls[0]).toMatch(/example\.com/);
    expect(selected.urls).toContain("https://example.com/pricing");
    expect(selected.urls).toContain("https://example.com/products/kit");
    expect(selected.urls).toContain("https://example.com/services");
    expect(selected.urls).not.toContain("https://example.com/privacy");
    expect(selected.urls).not.toContain("https://example.com/login");
    expect(selected.urls.length).toBeLessThanOrEqual(5);
  });

  it("builds a customer-safe monitoring goal", () => {
    const goal = defaultWebsiteMonitorGoal("Treat Street");
    expect(goal).toMatch(/Treat Street/);
    expect(goal).toMatch(/products|prices|offers/i);
    expect(goal).not.toMatch(/firecrawl/i);
  });
});

describe("website monitor change classifier", () => {
  it("ignores non-meaningful noise", () => {
    const changes = classifyMonitorPageEvent({
      url: "https://example.com/",
      status: "changed",
      isMeaningful: false,
      judgment: { meaningful: false, reason: "Cookie banner only" },
      diff: { text: "+cookie settings" },
    });
    expect(changes).toEqual([]);
  });

  it("classifies pricing field diffs without auto-creating promo posts", () => {
    const changes = classifyMonitorPageEvent({
      url: "https://example.com/pricing",
      status: "changed",
      isMeaningful: true,
      judgment: {
        meaningful: true,
        confidence: "high",
        reason: "Starter plan price changed",
        meaningfulChanges: [],
      },
      diff: {
        json: {
          "plans[0].price": { previous: "£19", current: "£25" },
        },
      },
    });
    expect(changes.length).toBeGreaterThan(0);
    expect(changes[0]?.changeType).toBe("PRICE_CHANGE");
    expect(changes[0]?.createsOpportunity).toBe(false);
    expect(changes[0]?.oldValue).toBe("£19");
    expect(changes[0]?.newValue).toBe("£25");
  });

  it("creates product launch opportunities from meaningful changes", () => {
    const changes = classifyMonitorPageEvent({
      url: "https://example.com/products/new-kit",
      status: "new",
      isMeaningful: true,
      judgment: {
        meaningful: true,
        confidence: "high",
        reason: "A new product page was published",
        meaningfulChanges: [
          {
            type: "added",
            after: "Hydration Launch Kit",
            reason: "New product listing",
          },
        ],
      },
    });
    expect(changes[0]?.changeType).toBe("NEW_PRODUCT");
    expect(changes[0]?.createsOpportunity).toBe(true);
    expect(changes[0]?.opportunityCategory).toBe("PRODUCT");
  });

  it("builds stable dedupe keys", () => {
    const key = eventDedupeKey({
      eventType: "monitor.page",
      monitorId: "m1",
      checkId: "c1",
      url: "https://example.com/pricing",
      status: "changed",
    });
    expect(key).toContain("monitor.page");
    expect(key).toContain("pricing");
  });
});

describe("website monitor webhook auth", () => {
  it("accepts matching bearer secrets", () => {
    expect(
      validateMonitorWebhookAuth({
        authorizationHeader: "Bearer secret-token-123",
        expectedSecret: "secret-token-123",
      }),
    ).toBe(true);
  });

  it("rejects missing or wrong secrets", () => {
    expect(
      validateMonitorWebhookAuth({
        authorizationHeader: "Bearer wrong",
        expectedSecret: "secret-token-123",
      }),
    ).toBe(false);
    expect(
      validateMonitorWebhookAuth({
        authorizationHeader: null,
        expectedSecret: "secret-token-123",
      }),
    ).toBe(false);
  });
});
