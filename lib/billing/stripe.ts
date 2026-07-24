import "server-only";
import Stripe from "stripe";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  getStripeEnvironment,
  requireStripeEnvironment,
} from "@/lib/billing/config";
import { unixToIso } from "@/lib/billing/policies";

let stripeClient: Stripe | undefined;

export function getStripeClient() {
  if (!stripeClient) {
    const environment = requireStripeEnvironment();
    stripeClient = new Stripe(environment.STRIPE_SECRET_KEY);
  }
  return stripeClient;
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

  const primaryItem = subscription.items.data[0];
  const { error } = await admin.rpc("sync_billing_subscription", {
    p_workspace_id: workspaceId,
    p_stripe_customer_id: customerId,
    p_stripe_subscription_id: subscription.id,
    p_stripe_price_id: primaryItem?.price.id ?? null,
    p_status: subscription.status,
    p_trial_started_at: unixToIso(subscription.trial_start),
    p_trial_ends_at: unixToIso(subscription.trial_end),
    p_current_period_started_at: unixToIso(
      primaryItem?.current_period_start,
    ),
    p_current_period_ends_at: unixToIso(primaryItem?.current_period_end),
    p_cancel_at_period_end: subscription.cancel_at_period_end,
    p_canceled_at: unixToIso(subscription.canceled_at),
    p_event_created: eventCreated,
  });
  if (error) throw error;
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
  const subscription = await getStripeClient().subscriptions.retrieve(
    subscriptionId,
  );
  await syncStripeSubscription(subscription, eventCreated);
}

export function getBillingPresentation() {
  const environment = getStripeEnvironment();
  return {
    enabled: environment.STRIPE_BILLING_ENABLED === "true",
    planName: environment.STRIPE_PLAN_NAME,
    priceDisplay: environment.STRIPE_PRICE_DISPLAY,
    trialDays: environment.STRIPE_TRIAL_DAYS,
  };
}
