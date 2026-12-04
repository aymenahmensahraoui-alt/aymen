/**
 * Stripe webhook logic (SPEC §8.3). Framework-free for tests.
 * The subscription status in our DB is ALWAYS derived from Stripe events, never from the browser.
 */
import type Stripe from "stripe";
import type { SupabaseClient } from "@supabase/supabase-js";
import { PLANS, planFromPriceId } from "@/lib/domain/plans";

const ts = (n?: number | null) => (n ? new Date(n * 1000).toISOString() : null);

async function upsertFromSubscription(db: SupabaseClient, sub: Stripe.Subscription) {
  const restaurantId = sub.metadata?.restaurant_id;
  if (!restaurantId) return "no_restaurant_metadata";
  const item = sub.items?.data?.[0] as any;
  const plan = planFromPriceId(item?.price?.id) ?? (sub.metadata?.plan as any) ?? null;
  // since API 2025-03-31 period fields live on the subscription item
  const periodStart = item?.current_period_start ?? (sub as any).current_period_start;
  const periodEnd = item?.current_period_end ?? (sub as any).current_period_end;
  const { error } = await db.from("subscriptions").upsert(
    {
      restaurant_id: restaurantId,
      stripe_customer_id: typeof sub.customer === "string" ? sub.customer : sub.customer.id,
      stripe_subscription_id: sub.id,
      plan,
      status: sub.status,
      trial_ends_at: ts(sub.trial_end),
      current_period_start: ts(periodStart),
      current_period_end: ts(periodEnd),
      cancel_at_period_end: sub.cancel_at_period_end,
      included_minutes: plan ? PLANS[plan as keyof typeof PLANS].includedMinutes : 0,
    },
    { onConflict: "restaurant_id" },
  );
  if (error) throw error;
  if (sub.status === "active" || sub.status === "trialing") {
    await db.from("restaurants").update({ status: "active" }).eq("id", restaurantId).neq("status", "deleting");
  }
  if (sub.status === "canceled" || sub.status === "unpaid") {
    await db.from("restaurants").update({ status: "suspended" }).eq("id", restaurantId).neq("status", "deleting");
  }
  return "ok";
}

export async function handleStripeEvent(db: SupabaseClient, event: Stripe.Event, retrieveSub?: (id: string) => Promise<Stripe.Subscription>) {
  // idempotency
  const { error: dup } = await db.from("webhook_events").insert({ provider: "stripe", event_id: event.id });
  if (dup) {
    if (dup.code === "23505") return "duplicate";
    throw dup;
  }
  switch (event.type) {
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted":
      return upsertFromSubscription(db, event.data.object as Stripe.Subscription);
    case "checkout.session.completed": {
      const cs = event.data.object as Stripe.Checkout.Session;
      if (cs.subscription && retrieveSub) {
        return upsertFromSubscription(db, await retrieveSub(typeof cs.subscription === "string" ? cs.subscription : cs.subscription.id));
      }
      return "ok";
    }
    case "invoice.paid": {
      const inv = event.data.object as any;
      const subId = inv.parent?.subscription_details?.subscription ?? inv.subscription;
      if (subId) {
        // new billing period -> reset the minute counter
        await db.from("subscriptions").update({ used_minutes_period: 0, status: "active" }).eq("stripe_subscription_id", subId);
      }
      return "ok";
    }
    case "invoice.payment_failed": {
      const inv = event.data.object as any;
      const subId = inv.parent?.subscription_details?.subscription ?? inv.subscription;
      if (subId) await db.from("subscriptions").update({ status: "past_due" }).eq("stripe_subscription_id", subId);
      return "ok";
    }
    case "customer.subscription.trial_will_end":
      return "ok"; // Stripe sends the reminder email itself when enabled in Billing settings
    default:
      return "ignored";
  }
}
