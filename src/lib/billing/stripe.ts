import "server-only";
import Stripe from "stripe";
import { need } from "@/lib/env";

let s: Stripe | null = null;
export function stripe() {
  s ??= new Stripe(need("STRIPE_SECRET_KEY"));
  return s;
}
