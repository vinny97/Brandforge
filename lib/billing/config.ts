import { z } from "zod";
import type { CreditPackKey } from "@/lib/billing/credit-packs";
import type { PlanKey } from "@/lib/billing/plans";

const optionalPriceId = z
  .string()
  .regex(/^price_[A-Za-z0-9]+$/)
  .optional();

const stripeEnvironmentSchema = z.object({
  STRIPE_BILLING_ENABLED: z.enum(["true", "false"]).default("false"),
  STRIPE_RESTRICTED_KEY: z.string().min(20).optional(),
  STRIPE_SECRET_KEY: z.string().min(20).optional(),
  STRIPE_WEBHOOK_SECRET: z
    .string()
    .regex(/^whsec_[A-Za-z0-9_]+$/)
    .optional(),
  STRIPE_STARTER_PRICE_ID: optionalPriceId,
  STRIPE_GROWTH_PRICE_ID: optionalPriceId,
  STRIPE_CREDITS_50_PRICE_ID: optionalPriceId,
  STRIPE_CREDITS_200_PRICE_ID: optionalPriceId,
  STRIPE_CREDITS_500_PRICE_ID: optionalPriceId,
});

export type StripeEnvironment = z.infer<typeof stripeEnvironmentSchema>;

export function getStripeEnvironment(): StripeEnvironment {
  const parsed = stripeEnvironmentSchema.safeParse(process.env);
  if (!parsed.success) {
    const fields = parsed.error.issues
      .map((issue) => issue.path.join("."))
      .join(", ");
    throw new Error(`Stripe environment configuration is invalid: ${fields}`);
  }
  return parsed.data;
}

export function isStripeBillingEnabled() {
  return getStripeEnvironment().STRIPE_BILLING_ENABLED === "true";
}

export function requireStripeEnvironment() {
  const environment = getStripeEnvironment();
  const apiKey =
    environment.STRIPE_RESTRICTED_KEY || environment.STRIPE_SECRET_KEY;
  if (
    environment.STRIPE_BILLING_ENABLED !== "true" ||
    !apiKey ||
    !environment.STRIPE_WEBHOOK_SECRET
  ) {
    throw new Error("Stripe billing is not fully configured.");
  }
  return {
    ...environment,
    apiKey,
    STRIPE_BILLING_ENABLED: "true" as const,
    STRIPE_WEBHOOK_SECRET: environment.STRIPE_WEBHOOK_SECRET,
  };
}

export function stripePriceForPlan(plan: Exclude<PlanKey, "FREE">) {
  const environment = requireStripeEnvironment();
  const priceId =
    plan === "STARTER"
      ? environment.STRIPE_STARTER_PRICE_ID
      : environment.STRIPE_GROWTH_PRICE_ID;
  if (!priceId) throw new Error(`${plan} Stripe price is not configured.`);
  return priceId;
}

export function stripePriceForCreditPack(pack: CreditPackKey) {
  const environment = requireStripeEnvironment();
  const priceId = {
    CREDITS_50: environment.STRIPE_CREDITS_50_PRICE_ID,
    CREDITS_200: environment.STRIPE_CREDITS_200_PRICE_ID,
    CREDITS_500: environment.STRIPE_CREDITS_500_PRICE_ID,
  }[pack];
  if (!priceId) throw new Error(`${pack} Stripe price is not configured.`);
  return priceId;
}

export function planForStripePrice(priceId: string): PlanKey | null {
  const environment = getStripeEnvironment();
  if (priceId === environment.STRIPE_STARTER_PRICE_ID) return "STARTER";
  if (priceId === environment.STRIPE_GROWTH_PRICE_ID) return "GROWTH";
  return null;
}

export function creditPackForStripePrice(
  priceId: string,
): CreditPackKey | null {
  const environment = getStripeEnvironment();
  if (priceId === environment.STRIPE_CREDITS_50_PRICE_ID) return "CREDITS_50";
  if (priceId === environment.STRIPE_CREDITS_200_PRICE_ID) return "CREDITS_200";
  if (priceId === environment.STRIPE_CREDITS_500_PRICE_ID) return "CREDITS_500";
  return null;
}
