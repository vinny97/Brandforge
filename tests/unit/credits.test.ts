import { describe, expect, it } from "vitest";
import {
  CREDIT_COSTS,
  creativeModeCreditAction,
} from "../../lib/billing/credit-costs";
import { CREDIT_PACKS, isCreditPackKey } from "../../lib/billing/credit-packs";
import {
  PLAN_CONFIG,
  canCreateBrand,
  canUseVideoGeneration,
  paidPlan,
} from "../../lib/billing/plans";
import { readFileSync } from "node:fs";

describe("BrandForge plans and credits", () => {
  it("keeps the public plan allowances and prices in one configuration", () => {
    expect(PLAN_CONFIG.FREE.monthlyCredits).toBe(10);
    expect(PLAN_CONFIG.STARTER.monthlyCredits).toBe(100);
    expect(PLAN_CONFIG.GROWTH.monthlyCredits).toBe(300);
    expect(PLAN_CONFIG.STARTER.monthlyPricePence).toBe(1199);
    expect(PLAN_CONFIG.GROWTH.monthlyPricePence).toBe(2499);
  });

  it("enforces plan capabilities through reusable helpers", () => {
    expect(canCreateBrand("FREE", 0)).toBe(true);
    expect(canCreateBrand("FREE", 1)).toBe(false);
    expect(canUseVideoGeneration("STARTER")).toBe(false);
    expect(canUseVideoGeneration("GROWTH")).toBe(true);
    expect(paidPlan("STARTER")).toBe(true);
    expect(paidPlan("FREE")).toBe(false);
  });

  it("maps approved pack and generation choices without client prices", () => {
    expect(isCreditPackKey("CREDITS_200")).toBe(true);
    expect(CREDIT_PACKS.CREDITS_500.credits).toBe(500);
    expect(CREDIT_COSTS.CAROUSEL_GENERATION).toBe(5);
    expect(creativeModeCreditAction("REGENERATE_VISUAL")).toBe(
      "IMAGE_REGENERATION",
    );
    expect(creativeModeCreditAction("EDIT")).toBeNull();
  });
});

describe("pricing and credit migration", () => {
  const migration = readFileSync(
    new URL(
      "../../supabase/migrations/202607250001_pricing_and_credits.sql",
      import.meta.url,
    ),
    "utf8",
  );

  it("uses an append-only ledger, reservations and webhook idempotency", () => {
    expect(migration).toContain("credit_transactions");
    expect(migration).toContain("credit_reservations");
    expect(migration).toContain("stripe_webhook_events");
    expect(migration).toContain("reserve_workspace_credits");
    expect(migration).toContain("for update");
    expect(migration).toContain("idempotency_key text not null unique");
  });
});

describe("failed generation credit safety", () => {
  const migration = readFileSync(
    new URL(
      "../../supabase/migrations/202608010004_failed_generation_credit_safety.sql",
      import.meta.url,
    ),
    "utf8",
  );

  it("refunds terminal failures atomically and idempotently", () => {
    expect(migration).toContain("status not in ('RESERVED', 'FINALIZED')");
    expect(migration).toContain("perform public.reverse_credit_reservation");
    expect(migration).toContain("if attempts >= maximum then");
    expect(migration).toContain("on conflict (idempotency_key) do nothing");
  });
});
