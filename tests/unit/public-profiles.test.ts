import { describe, expect, it } from "vitest";
import { publicProfileUrl } from "@/lib/onboarding/public-profiles";

describe("public profile URL construction", () => {
  it("builds canonical profile URLs from handles", () => {
    expect(publicProfileUrl("instagram", "brandforge")).toBe(
      "https://www.instagram.com/brandforge",
    );
    expect(publicProfileUrl("tiktok", "@influocial")).toBe(
      "https://www.tiktok.com/@influocial",
    );
    expect(publicProfileUrl("facebook", "brandforge")).toBe(
      "https://www.facebook.com/brandforge",
    );
    expect(publicProfileUrl("linkedin", "brandforge")).toBe(
      "https://www.linkedin.com/company/brandforge",
    );
  });

  it("accepts a pasted public profile URL", () => {
    expect(
      publicProfileUrl("instagram", "https://instagram.com/brandforge"),
    ).toBe("https://instagram.com/brandforge");
  });

  it("turns a Google Business search into a Maps URL", () => {
    expect(publicProfileUrl("google", "Canal Street Coffee, Manchester")).toBe(
      "https://www.google.com/maps/search/?api=1&query=Canal%20Street%20Coffee%2C%20Manchester",
    );
  });
});
