// One-time (TEST MODE first): creates products, monthly prices, the minutes meter and tiered overage prices.
// Usage: STRIPE_SECRET_KEY=sk_test_... node --experimental-strip-types scripts/stripe-setup.mjs
// ⚠️ VERIFY in Stripe docs "Billing meters" + "tiered pricing" before running in live mode.
import Stripe from "stripe";
import { PLANS } from "../src/lib/domain/plans.ts";

const key = process.env.STRIPE_SECRET_KEY;
if (!key?.startsWith("sk_test_") && process.env.ALLOW_LIVE !== "1") { console.error("Use a sk_test_ key (or ALLOW_LIVE=1)."); process.exit(1); }
const stripe = new Stripe(key);
const meter = await stripe.billing.meters.create({
  display_name: "Gesprächsminuten", event_name: process.env.STRIPE_METER_EVENT ?? "call_minutes",
  default_aggregation: { formula: "sum" }, customer_mapping: { type: "by_id", event_payload_key: "stripe_customer_id" },
});
for (const [id, p] of Object.entries(PLANS)) {
  const product = await stripe.products.create({ name: `RestaurantVoice ${p.name}`, metadata: { plan: id } });
  const price = await stripe.prices.create({ product: product.id, currency: "eur", unit_amount: p.priceEur * 100, recurring: { interval: "month" }, tax_behavior: "exclusive", metadata: { plan: id } });
  const overage = await stripe.prices.create({
    product: product.id, currency: "eur", tax_behavior: "exclusive",
    recurring: { interval: "month", usage_type: "metered", meter: meter.id },
    billing_scheme: "tiered", tiers_mode: "graduated",
    tiers: [{ up_to: p.includedMinutes, unit_amount: 0 }, { up_to: "inf", unit_amount: p.overageCentsPerMin }],
    metadata: { plan: id, kind: "overage" },
  });
  console.log(`${p.envPrice}=${price.id}\n${p.envOveragePrice}=${overage.id}`);
}
