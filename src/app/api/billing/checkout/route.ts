import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { stripe } from "@/lib/billing/stripe";
import { PLANS, TRIAL_DAYS } from "@/lib/domain/plans";
import { env, need } from "@/lib/env";

const Body = z.object({ plan: z.enum(["starter", "pro", "business"]) });

export async function POST(req: Request) {
  const { user, restaurant } = await getSession();
  if (!user || !restaurant) return NextResponse.json({ error: { code: "unauthorized" } }, { status: 401 });
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: { code: "bad_plan" } }, { status: 400 });
  const plan = PLANS[parsed.data.plan];

  const db = supabaseAdmin();
  const { data: sub } = await db.from("subscriptions").select("*").eq("restaurant_id", restaurant.id).maybeSingle();
  if (sub && ["active", "trialing", "past_due"].includes(sub.status)) {
    return NextResponse.json({ error: { code: "has_subscription", message: "Bitte im Kundenportal ändern." } }, { status: 409 });
  }
  const hadTrial = Boolean(sub?.trial_ends_at); // one trial per restaurant

  let customer = sub?.stripe_customer_id as string | undefined;
  if (!customer) {
    customer = (await stripe().customers.create({
      email: user.email, name: restaurant.name, metadata: { restaurant_id: restaurant.id },
    })).id;
    await db.from("subscriptions").upsert({ restaurant_id: restaurant.id, stripe_customer_id: customer, status: "incomplete" }, { onConflict: "restaurant_id" });
  }

  const lineItems: { price: string; quantity?: number }[] = [{ price: need(plan.envPrice), quantity: 1 }];
  const overage = process.env[plan.envOveragePrice];
  if (overage) lineItems.push({ price: overage }); // metered: no quantity

  const session = await stripe().checkout.sessions.create({
    mode: "subscription",
    customer,
    line_items: lineItems,
    payment_method_collection: "always", // card required even for the trial
    subscription_data: {
      ...(hadTrial ? {} : { trial_period_days: TRIAL_DAYS }),
      metadata: { restaurant_id: restaurant.id, plan: parsed.data.plan },
    },
    automatic_tax: { enabled: process.env.STRIPE_TAX_ENABLED === "true" },
    tax_id_collection: { enabled: true },
    customer_update: { name: "auto", address: "auto" },
    billing_address_collection: "required",
    locale: "de",
    success_url: `${env.appUrl()}/dashboard/billing?success=1`,
    cancel_url: `${env.appUrl()}/dashboard/billing?canceled=1`,
  });
  return NextResponse.json({ url: session.url });
}
