import { NextRequest, NextResponse } from "next/server";
import type Stripe from "stripe";
import { getStripeClient, syncCheckoutSession, syncStripeSubscription } from "@/lib/billing/stripe";
import { requireStripeEnvironment } from "@/lib/billing/config";

export const runtime = "nodejs";

const subscriptionEvents = new Set([
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "customer.subscription.paused",
  "customer.subscription.resumed",
  "customer.subscription.trial_will_end",
]);

export async function POST(request: NextRequest) {
  const signature = request.headers.get("stripe-signature");
  if (!signature) {
    return NextResponse.json({ error: "Missing Stripe signature." }, {
      status: 400,
    });
  }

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
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json({ error: "Invalid webhook signature." }, {
      status: 400,
    });
  }

  try {
    if (event.type === "checkout.session.completed") {
      await syncCheckoutSession(
        event.data.object as Stripe.Checkout.Session,
        event.created,
      );
    } else if (subscriptionEvents.has(event.type)) {
      await syncStripeSubscription(
        event.data.object as Stripe.Subscription,
        event.created,
      );
    } else if (
      event.type === "invoice.payment_failed" ||
      event.type === "invoice.paid"
    ) {
      const invoice = event.data.object as Stripe.Invoice;
      const subscriptionId =
        invoice.parent?.subscription_details?.subscription;
      if (typeof subscriptionId === "string") {
        const subscription =
          await getStripeClient().subscriptions.retrieve(subscriptionId);
        await syncStripeSubscription(subscription, event.created);
      }
    }
  } catch (error) {
    console.error("Stripe webhook processing failed", {
      eventId: event.id,
      eventType: event.type,
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json({ error: "Webhook processing failed." }, {
      status: 500,
    });
  }

  return NextResponse.json({ received: true });
}
