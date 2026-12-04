import { NextResponse } from "next/server";
import { getSession } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { stripe } from "@/lib/billing/stripe";
import { env } from "@/lib/env";

export async function POST() {
  const { user, restaurant } = await getSession();
  if (!user || !restaurant) return NextResponse.json({ error: { code: "unauthorized" } }, { status: 401 });
  const { data: sub } = await supabaseAdmin().from("subscriptions").select("stripe_customer_id").eq("restaurant_id", restaurant.id).maybeSingle();
  if (!sub?.stripe_customer_id) return NextResponse.json({ error: { code: "no_customer" } }, { status: 404 });
  const s = await stripe().billingPortal.sessions.create({ customer: sub.stripe_customer_id, return_url: `${env.appUrl()}/dashboard/billing` });
  return NextResponse.json({ url: s.url });
}
