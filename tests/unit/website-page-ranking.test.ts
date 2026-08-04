import { describe, expect, it } from "vitest";

import {
  detectBusinessTypeHint,
  detectPageType,
  rankWebsitePageCandidates,
  selectWebsitePageUrls,
} from "@/lib/business-research/page-ranking";

describe("website page ranking", () => {
  it("detects business types from homepage language", () => {
    expect(
      detectBusinessTypeHint({
        text: "Our SaaS platform and subscription dashboard",
      }),
    ).toBe("saas");
    expect(
      detectBusinessTypeHint({
        text: "Shop our collection and add to cart for free shipping",
      }),
    ).toBe("ecommerce");
    expect(
      detectBusinessTypeHint({
        text: "Local plumber booking appointments near you",
      }),
    ).toBe("local_service");
  });

  it("classifies common page paths", () => {
    expect(detectPageType("https://example.com/pricing")).toBe("PRICING");
    expect(detectPageType("https://example.com/privacy-policy")).toBe("LEGAL");
    expect(detectPageType("https://example.com/features")).toBe("FEATURE");
    expect(detectPageType("https://example.com/case-studies")).toBe(
      "CASE_STUDY",
    );
  });

  it("excludes legal and account routes and prioritises SaaS pages", () => {
    const ranked = selectWebsitePageUrls({
      homepageUrl: "https://acme.io/",
      limit: 5,
      businessType: "saas",
      candidates: [
        { url: "/login", label: "Sign in" },
        { url: "/privacy", label: "Privacy" },
        { url: "/features", label: "Features" },
        { url: "/pricing", label: "Pricing" },
        { url: "/customers", label: "Case studies" },
        { url: "/blog", label: "Blog" },
        { url: "https://outside.example/about", label: "External" },
      ],
    });
    const urls = ranked.map((item) => item.url);
    expect(urls).toContain("https://acme.io/features");
    expect(urls).toContain("https://acme.io/pricing");
    expect(urls).not.toContain("https://acme.io/login");
    expect(urls).not.toContain("https://acme.io/privacy");
    expect(urls[0]).toBe("https://acme.io/features");
  });

  it("prefers product pages for ecommerce", () => {
    const selected = rankWebsitePageCandidates({
      homepageUrl: "https://shop.example/",
      limit: 4,
      businessType: "ecommerce",
      candidates: [
        { url: "/collections/bestsellers", label: "Best sellers" },
        { url: "/products/mug", label: "Mug" },
        { url: "/about", label: "About" },
        { url: "/careers", label: "Careers" },
      ],
    }).filter((item) => item.selectedForDeepScan);
    expect(
      selected.some((item) => item.detectedPageType === "PRODUCT"),
    ).toBe(true);
    expect(selected.every((item) => item.detectedPageType !== "LEGAL")).toBe(
      true,
    );
  });

  it("prioritises service and gallery pages for local and beauty businesses", () => {
    const local = selectWebsitePageUrls({
      homepageUrl: "https://plumber.example/",
      limit: 5,
      businessType: "local_service",
      candidates: [
        { url: "/services/boilers", label: "Boiler repair" },
        { url: "/areas-we-cover", label: "Areas we cover" },
        { url: "/reviews", label: "Customer reviews" },
        { url: "/blog/news", label: "News" },
        { url: "/privacy", label: "Privacy" },
      ],
    }).map((item) => item.url);
    expect(local[0]).toContain("/services/");
    expect(local).toContain("https://plumber.example/areas-we-cover");
    expect(local).not.toContain("https://plumber.example/privacy");

    const beauty = selectWebsitePageUrls({
      homepageUrl: "https://salon.example/",
      limit: 4,
      businessType: "beauty",
      candidates: [
        { url: "/treatments", label: "Treatments" },
        { url: "/pricing", label: "Price list" },
        { url: "/gallery", label: "Gallery" },
        { url: "/login", label: "Client login" },
      ],
    }).map((item) => item.url);
    expect(beauty).toContain("https://salon.example/treatments");
    expect(beauty).toContain("https://salon.example/gallery");
    expect(beauty).not.toContain("https://salon.example/login");
  });

  it("prioritises menu and rooms for hospitality", () => {
    const selected = selectWebsitePageUrls({
      homepageUrl: "https://inn.example/",
      limit: 4,
      businessType: "hospitality",
      candidates: [
        { url: "/menu", label: "Menu" },
        { url: "/rooms", label: "Rooms" },
        { url: "/events", label: "Events" },
        { url: "/terms", label: "Terms" },
      ],
    }).map((item) => item.url);
    expect(selected.some((url) => url.includes("menu") || url.includes("rooms"))).toBe(
      true,
    );
    expect(selected).not.toContain("https://inn.example/terms");
  });
});
