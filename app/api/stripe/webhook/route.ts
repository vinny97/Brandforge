import { NextRequest, NextResponse } from "next/server";
import type Stripe from "stripe";
import {
  getStripeClient,
  planAndIntervalForSubscription,
  syncCheckoutSession,
  syncStripeSubscription,
} from "@/lib/billing/stripe";
import {
  creditPackForStripePrice,
  planForStripePrice,
  requireStripeEnvironment,
} from "@/lib/billing/config";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { CREDIT_PACKS } from "@/lib/billing/credit-packs";
import { grantPurchasedCredits, setPlanAllowance } from "@/lib/billing/credits";
import { unixToIso } from "@/lib/billing/policies";
import { creditsForPlan } from "@/lib/billing/plans";

export const runtime = "nodejs";

const subscriptionEvents = new Set([
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "customer.subscription.paused",
  "customer.subscription.resumed",
  "customer.subscription.trial_will_end",
]);

async function beginWebhook(event: Stripe.Event) {
  const admin = createSupabaseAdminClient();
  const existing = await admin
    .from("stripe_webhook_events")
    .select("processed")
    .eq("stripe_event_id", event.id)
    .maybeSingle();
  if (existing.error) throw existing.error;
  if (existing.data?.processed) return false;
  if (!existing.data) {
    const { error } = await admin.from("stripe_webhook_events").insert({
      stripe_event_id: event.id,
      event_type: event.type,
      payload: event,
    });
    if (error && error.code !== "23505") throw error;
  }
  return true;
}

async function finishWebhook(eventId: string) {
  const { error } = await createSupabaseAdminClient()
    .from("stripe_webhook_events")
    .update({
      processed: true,
      processing_error: null,
      processed_at: new Date().toISOString(),
    })
    .eq("stripe_event_id", eventId);
  if (error) throw error;
}

async function recordWebhookFailure(eventId: string, error: unknown) {
  await createSupabaseAdminClient()
    .from("stripe_webhook_events")
    .update({
      processing_error:
        (error instanceof Error
          ? error.message
          : error && typeof error === "object"
            ? JSON.stringify(error)
            : String(error)).slice(0, 2_000),
    })
    .eq("stripe_event_id", eventId);
}

async function processCreditPurchase(
  session: Stripe.Checkout.Session,
  event: Stripe.Event,
) {
  if (session.payment_status !== "paid")
    throw new Error(`Credit Checkout ${session.id} is not paid.`);
  const workspaceId = session.metadata?.workspace_id;
  if (!workspaceId)
    throw new Error(`Credit Checkout ${session.id} has no workspace.`);
  const items = await getStripeClient().checkout.sessions.listLineItems(
    session.id,
    { limit: 10 },
  );
  const priceId = items.data[0]?.price?.id;
  const pack = priceId ? creditPackForStripePrice(priceId) : null;
  if (!pack || session.metadata?.credit_pack !== pack)
    throw new Error(`Credit Checkout ${session.id} has an unknown price.`);
  await grantPurchasedCredits({
    workspaceId,
    credits: CREDIT_PACKS[pack].credits,
    idempotencyKey: `stripe-event:${event.id}`,
    stripeCheckoutSessionId: session.id,
    metadata: { pack, priceId },
  });
}

async function resetPaidAllowance(
  subscription: Stripe.Subscription,
  invoiceId: string,
) {
  const {
    primaryItem: item,
    plan,
    billingInterval,
  } = planAndIntervalForSubscription(subscription);
  const workspaceId = subscription.metadata.workspace_id;
  const periodStart = unixToIso(item?.current_period_start);
  const periodEnd = unixToIso(item?.current_period_end);
  if (!plan || plan === "FREE" || !workspaceId || !periodStart || !periodEnd)
    throw new Error(
      `Cannot reset credits for subscription ${subscription.id}.`,
    );
  await setPlanAllowance({
    workspaceId,
    plan,
    periodStart,
    periodEnd,
    idempotencyKey: `stripe-invoice:${invoiceId}`,
    reset: true,
    allowance: creditsForPlan(plan, billingInterval),
  });
}

async function processEvent(event: Stripe.Event) {
  if (
    event.type === "checkout.session.completed" ||
    event.type === "checkout.session.async_payment_succeeded"
  ) {
    const session = event.data.object as Stripe.Checkout.Session;
    if (session.mode === "payment") {
      await processCreditPurchase(session, event);
    } else {
      await syncCheckoutSession(session, event.created);
    }
    return;
  }

  if (subscriptionEvents.has(event.type)) {
    const subscription = event.data.object as Stripe.Subscription;
    await syncStripeSubscription(subscription, event.created);
    if (event.type === "customer.subscription.deleted") {
      const workspaceId = subscription.metadata.workspace_id;
      if (!workspaceId)
        throw new Error(
          `Deleted subscription ${subscription.id} has no workspace.`,
        );
      const start = new Date();
      const end = new Date(start);
      end.setUTCMonth(end.getUTCMonth() + 1);
      await setPlanAllowance({
        workspaceId,
        plan: "FREE",
        periodStart: start.toISOString(),
        periodEnd: end.toISOString(),
        idempotencyKey: `subscription-deleted:${subscription.id}:${event.id}`,
        reset: true,
      });
    }
    return;
  }

  if (
    event.type === "invoice.payment_failed" ||
    event.type === "invoice.paid"
  ) {
    const invoice = event.data.object as Stripe.Invoice;
    const subscriptionId = invoice.parent?.subscription_details?.subscription;
    if (typeof subscriptionId !== "string") return;
    const subscription =
      await getStripeClient().subscriptions.retrieve(subscriptionId);
    await syncStripeSubscription(subscription, event.created);
    if (event.type === "invoice.paid")
      await resetPaidAllowance(subscription, invoice.id);
  }
}

export async function POST(request: NextRequest) {
  const signature = request.headers.get("stripe-signature");
  if (!signature)
    return NextResponse.json(
      { error: "Missing Stripe signature." },
      {
        status: 400,
      },
    );

  let event: Stripe.Event;
  try {
    const payload = await request.text();
    event = await getStripeClient().webhooks.constructEventAsync(
      payload,
      signature,
      requireStripeEnvironment().STRIPE_WEBHOOK_SECRET,
    );
  } catch (error) {
    console.error("Stripe webhook signature verification failed", {
      error:
        error instanceof Error
          ? error.message
          : error && typeof error === "object"
            ? JSON.stringify(error)
            : String(error),
    });
    return NextResponse.json(
      { error: "Invalid webhook signature." },
      {
        status: 400,
      },
    );
  }

  try {
    if (!(await beginWebhook(event)))
      return NextResponse.json({ received: true, duplicate: true });
    await processEvent(event);
    await finishWebhook(event.id);
  } catch (error) {
    await recordWebhookFailure(event.id, error);
    console.error("Stripe webhook processing failed", {
      eventId: event.id,
      eventType: event.type,
      error:
        error instanceof Error
          ? error.message
          : error && typeof error === "object"
            ? JSON.stringify(error)
            : String(error),
    });
    return NextResponse.json(
      { error: "Webhook processing failed." },
      {
        status: 500,
      },
    );
  }
  return NextResponse.json({ received: true });
}
