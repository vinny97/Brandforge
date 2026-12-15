import { describe, expect, it } from "vitest";
import { getLaunchCountdown, launchConfig } from "@/lib/config/launch";
import { waitlistSignupSchema } from "@/lib/marketing/waitlist";

describe("launch waitlist validation", () => {
  it("normalizes email and bare domain website URLs", () => {
    const parsed = waitlistSignupSchema.safeParse({
      email: "  Founder@Example.CO.UK ",
      websiteUrl: "example.co.uk",
      businessName: "  North Roast Coffee ",
    });

    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    expect(parsed.data.email).toBe("founder@example.co.uk");
    expect(parsed.data.websiteUrl).toBe("https://example.co.uk/");
    expect(parsed.data.businessName).toBe("North Roast Coffee");
    expect(parsed.data.source).toBe("waitlist_page");
  });

  it("allows optional website and business name to be omitted or blank", () => {
    const parsed = waitlistSignupSchema.safeParse({
      email: "owner@shop.co.uk",
      websiteUrl: "   ",
      businessName: "",
    });

    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    expect(parsed.data.websiteUrl).toBeUndefined();
    expect(parsed.data.businessName).toBeUndefined();
  });

  it("rejects invalid email addresses and malformed website URLs", () => {
    const badEmail = waitlistSignupSchema.safeParse({
      email: "not-an-email",
    });
    expect(badEmail.success).toBe(false);

    const badUrl = waitlistSignupSchema.safeParse({
      email: "owner@shop.co.uk",
      websiteUrl: "not a url",
    });
    expect(badUrl.success).toBe(false);
  });
});

describe("getLaunchCountdown", () => {
  it("computes remaining days, hours, and minutes before launch", () => {
    const target = Date.parse(launchConfig.launchDateIso);
    const twoDaysThreeHoursFiveMinsBefore = new Date(
      target - ((2 * 24 + 3) * 60 + 5) * 60_000,
    );
    expect(getLaunchCountdown(twoDaysThreeHoursFiveMinsBefore)).toEqual({
      days: 2,
      hours: 3,
      minutes: 5,
      isLaunched: false,
    });
  });

  it("marks isLaunched true at or after launch timestamp", () => {
    const afterLaunch = new Date(Date.parse(launchConfig.launchDateIso) + 1000);
    expect(getLaunchCountdown(afterLaunch)).toEqual({
      days: 0,
      hours: 0,
      minutes: 0,
      isLaunched: true,
    });
  });
});
