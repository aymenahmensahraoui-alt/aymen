/** Stripe webhook flow with REAL signature verification (stripe library test helper) + real DB. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import Stripe from "stripe";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { handleStripeEvent } from "@/lib/billing/webhook";

const url = process.env.TEST_SUPABASE_URL;
const key = process.env.TEST_SUPABASE_SERVICE_KEY;
const d = url && key ? describe : describe.skip;
const stripe = new Stripe("sk_test_dummy");
const WHSEC = "whsec_test_secret";

let db: SupabaseClient;
let userId = "";
let restId = "";
const subId = "sub_" + randomUUID().slice(0, 8);

function signed(type: string, object: unknown) {
  const payload = JSON.stringify({ id: "evt_" + randomUUID(), object: "event", type, data: { object }, api_version: "2025-03-31.basil", created: 1, livemode: false, pending_webhooks: 0, request: null });
  const header = stripe.webhooks.generateTestHeaderString({ payload, secret: WHSEC });
  return { payload, header };
}
const sub = (status: string) => ({
  id: subId, object: "subscription", customer: "cus_123", status, cancel_at_period_end: false,
  trial_end: Math.floor(Date.now() / 1000) + 7 * 86400, metadata: { restaurant_id: restId, plan: "pro" },
  items: { data: [{ price: { id: "price_pro" }, current_period_start: 1764800000, current_period_end: 1767400000 }] },
});

d("Stripe webhooks", () => {
  beforeAll(async () => {
    process.env.STRIPE_PRICE_PRO = "price_pro";
    db = createClient(url!, key!, { auth: { persistSession: false } });
    const { data: u } = await db.auth.admin.createUser({ email: `st-${randomUUID()}@test.de`, password: "testtest123", email_confirm: true });
    userId = u.user!.id;
    restId = (await db.from("restaurants").insert({ owner_id: userId, name: "Stripe Test" }).select("id").single()).data!.id;
  });
  afterAll(async () => { if (userId) await db.auth.admin.deleteUser(userId); });

  it("rejects a forged signature", () => {
    const { payload } = signed("customer.subscription.created", sub("trialing"));
    expect(() => stripe.webhooks.constructEvent(payload, "t=1,v1=deadbeef", WHSEC)).toThrow();
  });

  it("subscription.created -> trialing, plan pro, 700 minutes, restaurant active", async () => {
    const { payload, header } = signed("customer.subscription.created", sub("trialing"));
    const ev = stripe.webhooks.constructEvent(payload, header, WHSEC);
    expect(await handleStripeEvent(db, ev)).toBe("ok");
    const { data } = await db.from("subscriptions").select("*").eq("restaurant_id", restId).single();
    expect(data).toMatchObject({ status: "trialing", plan: "pro", included_minutes: 700, stripe_subscription_id: subId });
    expect(data!.current_period_end).toBeTruthy();
    expect((await db.from("restaurants").select("status").eq("id", restId).single()).data!.status).toBe("active");
  });

  it("same event twice is ignored (idempotent)", async () => {
    const { payload, header } = signed("customer.subscription.updated", sub("active"));
    const ev = stripe.webhooks.constructEvent(payload, header, WHSEC);
    expect(await handleStripeEvent(db, ev)).toBe("ok");
    expect(await handleStripeEvent(db, ev)).toBe("duplicate");
  });

  it("invoice.payment_failed -> past_due; invoice.paid -> active and minutes reset", async () => {
    await db.from("subscriptions").update({ used_minutes_period: 55 }).eq("restaurant_id", restId);
    const f = signed("invoice.payment_failed", { id: "in_1", object: "invoice", parent: { subscription_details: { subscription: subId } } });
    await handleStripeEvent(db, stripe.webhooks.constructEvent(f.payload, f.header, WHSEC));
    expect((await db.from("subscriptions").select("status").eq("restaurant_id", restId).single()).data!.status).toBe("past_due");
    const p = signed("invoice.paid", { id: "in_2", object: "invoice", parent: { subscription_details: { subscription: subId } } });
    await handleStripeEvent(db, stripe.webhooks.constructEvent(p.payload, p.header, WHSEC));
    const { data } = await db.from("subscriptions").select("status,used_minutes_period").eq("restaurant_id", restId).single();
    expect(data).toMatchObject({ status: "active" });
    expect(Number(data!.used_minutes_period)).toBe(0);
  });

  it("subscription.deleted -> canceled and restaurant suspended", async () => {
    const { payload, header } = signed("customer.subscription.deleted", sub("canceled"));
    await handleStripeEvent(db, stripe.webhooks.constructEvent(payload, header, WHSEC));
    expect((await db.from("subscriptions").select("status").eq("restaurant_id", restId).single()).data!.status).toBe("canceled");
    expect((await db.from("restaurants").select("status").eq("id", restId).single()).data!.status).toBe("suspended");
  });
});
