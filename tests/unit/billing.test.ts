import { describe, expect, it } from "vitest";
import {
  BILLING_TRIAL_DAYS,
  billingStatusAllowsAccess,
  safeBillingReturnPath,
  unixToIso,
} from "../../lib/billing/policies";
import { readFileSync } from "node:fs";

describe("billing access policy", () => {
  it("allows only active subscriptions and card-backed trials", () => {
    expect(billingStatusAllowsAccess("not_started")).toBe(false);
    expect(billingStatusAllowsAccess("trialing")).toBe(true);
    expect(billingStatusAllowsAccess("active")).toBe(true);
    expect(billingStatusAllowsAccess("past_due")).toBe(false);
    expect(billingStatusAllowsAccess("unpaid")).toBe(false);
    expect(billingStatusAllowsAccess("canceled")).toBe(false);
    expect(billingStatusAllowsAccess(null)).toBe(false);
  });

  it("uses a three-day trial", () => {
    expect(BILLING_TRIAL_DAYS).toBe(3);
  });

  it("only accepts same-origin relative return paths", () => {
    expect(safeBillingReturnPath("/app/onboarding?step=review")).toBe(
      "/app/onboarding?step=review",
    );
    expect(safeBillingReturnPath("//evil.example")).toBe("/app");
    expect(safeBillingReturnPath("https://evil.example")).toBe("/app");
    expect(safeBillingReturnPath(undefined)).toBe("/app");
  });

  it("converts Stripe timestamps to ISO values", () => {
    expect(unixToIso(1_800_000_000)).toBe("2027-01-15T08:00:00.000Z");
    expect(unixToIso(null)).toBeNull();
  });
});

describe("Stripe billing migration", () => {
  const migration = readFileSync(
    new URL(
      "../../supabase/migrations/202607240001_stripe_billing.sql",
      import.meta.url,
    ),
    "utf8",
  );

  it("keeps subscription updates ordered and service-role only", () => {
    expect(migration).toContain("last_stripe_event_created");
    expect(migration).toContain("sync_billing_subscription");
    expect(migration).toContain("grant execute");
    expect(migration).toContain("to service_role");
  });

  it("lets workspace members read billing state without client writes", () => {
    expect(migration).toContain("billing_subscriptions_select_member");
    expect(migration).not.toContain("billing_subscriptions_insert_member");
  });
});

describe("subscription checkout", () => {
  const route = readFileSync(
    new URL("../../app/api/stripe/checkout/route.ts", import.meta.url),
    "utf8",
  );

  it("requires a card and starts a three-day trial for new subscriptions", () => {
    expect(route).toContain('payment_method_collection: "always"');
    expect(route).toContain("trial_period_days: BILLING_TRIAL_DAYS");
  });
});
