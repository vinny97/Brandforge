import { z } from "zod";

const stripeEnvironmentSchema = z.object({
  STRIPE_BILLING_ENABLED: z.enum(["true", "false"]).default("false"),
  STRIPE_SECRET_KEY: z.string().min(20).optional(),
  STRIPE_WEBHOOK_SECRET: z
    .string()
    .regex(/^whsec_[A-Za-z0-9_]+$/)
    .optional(),
  STRIPE_PRICE_ID: z
    .string()
    .regex(/^price_[A-Za-z0-9]+$/)
    .optional(),
  STRIPE_PLAN_NAME: z.string().min(2).max(80).default("BrandForge Core"),
  STRIPE_PRICE_DISPLAY: z
    .string()
    .min(2)
    .max(80)
    .default("Price shown in checkout"),
  STRIPE_TRIAL_DAYS: z.coerce.number().int().min(1).max(90).default(7),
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
  if (
    environment.STRIPE_BILLING_ENABLED !== "true" ||
    !environment.STRIPE_SECRET_KEY ||
    !environment.STRIPE_WEBHOOK_SECRET ||
    !environment.STRIPE_PRICE_ID
  ) {
    throw new Error("Stripe billing is not fully configured.");
  }
  return environment as StripeEnvironment & {
    STRIPE_BILLING_ENABLED: "true";
    STRIPE_SECRET_KEY: string;
    STRIPE_WEBHOOK_SECRET: string;
    STRIPE_PRICE_ID: string;
  };
}
