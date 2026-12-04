/**
 * Subscription plans (DECISION 5, chosen by Claude — adjust after measuring real cost/minute in Phase 3).
 * Cost assumption: ~0.15–0.25 € per call minute (Vapi + STT + LLM + TTS + Twilio).
 * Prices are net (zzgl. MwSt.). Stripe price IDs come from env.
 */
export type PlanId = "starter" | "pro" | "business";

export const PLANS: Record<PlanId, {
  name: string;
  priceEur: number;
  includedMinutes: number;
  overageCentsPerMin: number;
  languages: number;
  features: string[];
  envPrice: string;
  envOveragePrice: string;
}> = {
  starter: {
    name: "Starter",
    priceEur: 89,
    includedMinutes: 250,
    overageCentsPerMin: 39,
    languages: 2,
    features: ["Telefon-Assistentin 24/7", "Bestellungen & Reservierungen", "SMS-Bestätigung für Gäste", "2 Sprachen"],
    envPrice: "STRIPE_PRICE_STARTER",
    envOveragePrice: "STRIPE_PRICE_STARTER_OVERAGE",
  },
  pro: {
    name: "Pro",
    priceEur: 179,
    includedMinutes: 700,
    overageCentsPerMin: 35,
    languages: 5,
    features: ["Alles aus Starter", "Alle 5 Sprachen (DE, EN, FR, AR, TR)", "WhatsApp-Benachrichtigung", "Gesprächsaufzeichnung (optional)", "Statistiken"],
    envPrice: "STRIPE_PRICE_PRO",
    envOveragePrice: "STRIPE_PRICE_PRO_OVERAGE",
  },
  business: {
    name: "Business",
    priceEur: 349,
    includedMinutes: 1800,
    overageCentsPerMin: 29,
    languages: 5,
    features: ["Alles aus Pro", "1.800 Minuten inklusive", "Priorisierter Support", "Persönliche Einrichtung"],
    envPrice: "STRIPE_PRICE_BUSINESS",
    envOveragePrice: "STRIPE_PRICE_BUSINESS_OVERAGE",
  },
};

/** DECISION 6: 7-day trial, card required, capped minutes so trials can't burn money. */
export const TRIAL_DAYS = 7;
export const TRIAL_MINUTES = 60;
/** grace period after a failed payment before the agent stops taking orders */
export const PAST_DUE_GRACE_DAYS = 7;

export function planFromPriceId(priceId: string | undefined | null): PlanId | null {
  if (!priceId) return null;
  for (const [id, p] of Object.entries(PLANS)) if (process.env[p.envPrice] === priceId) return id as PlanId;
  return null;
}

/** Is the agent allowed to serve calls for this subscription state? */
export function serviceAllowed(sub: {
  status: string;
  current_period_end?: string | null;
  used_minutes_period?: number | string | null;
  included_minutes?: number | null;
} | null, now = new Date()): { allowed: boolean; reason?: string } {
  if (!sub) return { allowed: false, reason: "no_subscription" };
  if (sub.status === "trialing") {
    return Number(sub.used_minutes_period ?? 0) < TRIAL_MINUTES ? { allowed: true } : { allowed: false, reason: "trial_minutes_used" };
  }
  if (sub.status === "active") return { allowed: true };
  if (sub.status === "past_due" && sub.current_period_end) {
    const grace = new Date(sub.current_period_end).getTime() + PAST_DUE_GRACE_DAYS * 86400000;
    return now.getTime() < grace ? { allowed: true } : { allowed: false, reason: "payment_failed" };
  }
  return { allowed: false, reason: sub.status };
}
