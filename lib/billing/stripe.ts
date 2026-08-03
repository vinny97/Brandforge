import "server-only";
import Stripe from "stripe";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  getStripeEnvironment,
  planForStripePrice,
  requireStripeEnvironment,
  stripePriceForPlan,
} from "@/lib/billing/config";
import { BILLING_TRIAL_DAYS, unixToIso } from "@/lib/billing/policies";
import {
  annualPricePence,
  creditsForPlan,
  isPlanKey,
  PLAN_CONFIG,
  type BillingInterval,
  type PlanKey,
} from "@/lib/billing/plans";
import {
  ensureWorkspaceBilling,
  setPlanAllowance,
} from "@/lib/billing/credits";
import { OnboardingPreviewService } from "@/lib/onboarding/preview-service";

let stripeClient: Stripe | undefined;

export function getStripeClient() {
  if (!stripeClient) {
    const environment = requireStripeEnvironment();
    stripeClient = new Stripe(environment.apiKey);
  }
  return stripeClient;
}

export async function getAnnualStripePrice(plan: Exclude<PlanKey, "FREE">) {
  const stripe = getStripeClient();
  const lookupKey = `brandforge_${plan.toLowerCase()}_annual`;
  const existing = await stripe.prices.list({
    lookup_keys: [lookupKey],
    active: true,
    limit: 1,
  });
  if (existing.data[0]) return existing.data[0].id;

  const monthlyPrice = await stripe.prices.retrieve(stripePriceForPlan(plan));
  const product =
    typeof monthlyPrice.product === "string"
      ? monthlyPrice.product
      : monthlyPrice.product.id;
  const created = await stripe.prices.create({
    product,
    currency: monthlyPrice.currency,
    unit_amount: annualPricePence(plan),
    recurring: { interval: "year" },
    lookup_key: lookupKey,
    nickname: `BrandForge ${PLAN_CONFIG[plan].name} annual`,
    metadata: { plan, billing_interval: "ANNUAL" },
  });
  return created.id;
}

export function planAndIntervalForSubscription(
  subscription: Stripe.Subscription,
) {
  const primaryItem = subscription.items.data[0];
  const priceId = primaryItem?.price.id ?? null;
  const metadataPlan = subscription.metadata.plan;
  const plan =
    (priceId ? planForStripePrice(priceId) : null) ??
    (isPlanKey(metadataPlan) ? metadataPlan : null);
  const billingInterval: BillingInterval =
    subscription.metadata.billing_interval === "ANNUAL" ||
    primaryItem?.price.recurring?.interval === "year"
      ? "ANNUAL"
      : "MONTHLY";
  return { plan, billingInterval, priceId, primaryItem };
}

export async function getWorkspaceBilling(workspaceId: string) {
  const { data, error } = await createSupabaseAdminClient()
    .from("billing_subscriptions")
    .select("*")
    .eq("workspace_id", workspaceId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function createOrGetStripeCustomer(input: {
  workspaceId: string;
  userId: string;
  email: string;
  name?: string | null;
}) {
  await ensureWorkspaceBilling(input.workspaceId);
  const existing = await getWorkspaceBilling(input.workspaceId);
  if (existing?.stripe_customer_id) return existing.stripe_customer_id;

  const stripe = getStripeClient();
  const customer = await stripe.customers.create(
    {
      email: input.email,
      name: input.name || undefined,
      metadata: {
        workspace_id: input.workspaceId,
        owner_user_id: input.userId,
      },
    },
    { idempotencyKey: `brandforge-customer-${input.workspaceId}` },
  );

  const { error } = await createSupabaseAdminClient()
    .from("billing_subscriptions")
    .upsert(
      {
        workspace_id: input.workspaceId,
        stripe_customer_id: customer.id,
        status: "not_started",
      },
      { onConflict: "workspace_id" },
    );
  if (error) throw error;
  return customer.id;
}

export async function syncStripeSubscription(
  subscription: Stripe.Subscription,
  eventCreated = Math.floor(Date.now() / 1000),
) {
  const customerId =
    typeof subscription.customer === "string"
      ? subscription.customer
      : subscription.customer.id;
  const admin = createSupabaseAdminClient();
  const existing = await admin
    .from("billing_subscriptions")
    .select("workspace_id")
    .eq("stripe_customer_id", customerId)
    .maybeSingle();
  if (existing.error) throw existing.error;

  const workspaceId =
    subscription.metadata.workspace_id || existing.data?.workspace_id;
  if (!workspaceId) {
    throw new Error(
      `Stripe subscription ${subscription.id} is missing a workspace reference.`,
    );
  }

  const { plan, billingInterval, priceId, primaryItem } =
    planAndIntervalForSubscription(subscription);
  if (!plan || plan === "FREE") {
    throw new Error(
      `Stripe subscription ${subscription.id} uses an unknown price.`,
    );
  }
  const { error } = await admin.rpc("sync_billing_subscription", {
    p_workspace_id: workspaceId,
    p_stripe_customer_id: customerId,
    p_stripe_subscription_id: subscription.id,
    p_stripe_price_id: priceId,
    p_status: subscription.status,
    p_trial_started_at: unixToIso(subscription.trial_start),
    p_trial_ends_at: unixToIso(subscription.trial_end),
    p_current_period_started_at: unixToIso(primaryItem?.current_period_start),
    p_current_period_ends_at: unixToIso(primaryItem?.current_period_end),
    p_cancel_at_period_end: subscription.cancel_at_period_end,
    p_canceled_at: unixToIso(subscription.canceled_at),
    p_event_created: eventCreated,
  });
  if (error) throw error;
  const intervalUpdate = await admin
    .from("billing_subscriptions")
    .update({ billing_interval: billingInterval })
    .eq("workspace_id", workspaceId);
  if (intervalUpdate.error) throw intervalUpdate.error;
  const periodStart = unixToIso(primaryItem?.current_period_start);
  const periodEnd = unixToIso(primaryItem?.current_period_end);
  if (periodStart && periodEnd) {
    const existingPlan = (await getWorkspaceBilling(workspaceId))?.plan as
      | PlanKey
      | undefined;
    await setPlanAllowance({
      workspaceId,
      plan,
      periodStart,
      periodEnd,
      idempotencyKey: `subscription-plan:${subscription.id}:${priceId}:${primaryItem?.current_period_start}`,
      allowance: creditsForPlan(plan, billingInterval),
      reset:
        existingPlan === "FREE" ||
        PLAN_CONFIG[plan].monthlyCredits <
          PLAN_CONFIG[existingPlan ?? "FREE"].monthlyCredits,
      });
  }
  if (["trialing", "active"].includes(subscription.status)) {
    await new OnboardingPreviewService(admin).unlockForWorkspace(workspaceId);
  }
}

export async function syncCheckoutSession(
  session: Stripe.Checkout.Session,
  eventCreated?: number,
) {
  if (!session.subscription) return;
  const subscriptionId =
    typeof session.subscription === "string"
      ? session.subscription
      : session.subscription.id;
  const subscription =
    await getStripeClient().subscriptions.retrieve(subscriptionId);
  await syncStripeSubscription(subscription, eventCreated);
}

export function getBillingPresentation() {
  return {
    enabled: getStripeEnvironment().STRIPE_BILLING_ENABLED === "true",
    planName: PLAN_CONFIG.STARTER.name,
    priceDisplay: PLAN_CONFIG.STARTER.priceDisplay,
    trialDays: BILLING_TRIAL_DAYS,
  };
}
