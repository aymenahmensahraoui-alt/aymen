import { NextResponse } from "next/server";
import { stripe } from "@/lib/billing/stripe";
import { handleStripeEvent } from "@/lib/billing/webhook";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { need } from "@/lib/env";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const raw = await req.text(); // raw body required for signature check
  const sig = req.headers.get("stripe-signature");
  let event;
  try {
    event = stripe().webhooks.constructEvent(raw, sig ?? "", need("STRIPE_WEBHOOK_SECRET"));
  } catch {
    return NextResponse.json({ error: "bad signature" }, { status: 400 });
  }
  try {
    const result = await handleStripeEvent(supabaseAdmin(), event, (id) => stripe().subscriptions.retrieve(id));
    return NextResponse.json({ received: true, result });
  } catch (e) {
    console.error("[stripe webhook]", (e as Error).message);
    return NextResponse.json({ error: "internal" }, { status: 500 }); // Stripe retries
  }
}
