/**
 * Reports finished call minutes to Stripe Billing Meters (event name STRIPE_METER_EVENT, default "call_minutes").
 * The overage price is a metered, tiered price: the first N minutes (plan) cost 0 € — Stripe does the math.
 * ⚠️ VERIFY: create the meter + tiered prices in Stripe (scripts/stripe-setup.mjs) before enabling.
 */
import { NextResponse } from "next/server";
import { cronAuthorized } from "@/lib/cron";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { stripe } from "@/lib/billing/stripe";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (!cronAuthorized(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const db = supabaseAdmin();
  const { data: calls } = await db
    .from("calls")
    .select("id, restaurant_id, duration_sec")
    .eq("status", "ended").eq("is_test", false).eq("usage_reported", false)
    .gt("duration_sec", 0).limit(200);
  let reported = 0;
  for (const c of calls ?? []) {
    const { data: sub } = await db.from("subscriptions").select("stripe_customer_id").eq("restaurant_id", c.restaurant_id).maybeSingle();
    if (sub?.stripe_customer_id) {
      await stripe().billing.meterEvents.create({
        event_name: process.env.STRIPE_METER_EVENT ?? "call_minutes",
        identifier: `call-${c.id}`, // idempotent on Stripe's side
        payload: { stripe_customer_id: sub.stripe_customer_id, value: String(Math.ceil((c.duration_sec ?? 0) / 60)) },
      });
      reported++;
    }
    await db.from("calls").update({ usage_reported: true }).eq("id", c.id);
  }
  return NextResponse.json({ reported });
}
