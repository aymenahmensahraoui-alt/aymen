/**
 * Full account deletion (GDPR Art. 17, SPEC §2.8). Order matters: external services first, DB last.
 * Stripe invoices stay at Stripe (tax law, 10 years) but are no longer linked to any data here.
 * Each external step is best-effort and logged; the DB delete (cascade) always runs.
 */
import "server-only";
import { supabaseAdmin, audit } from "@/lib/supabase/admin";
import { stripe } from "@/lib/billing/stripe";
import { releaseNumber } from "@/lib/twilio";
import { vapiApi } from "@/lib/vapi/api";

export async function deleteAccount(userId: string, restaurantId: string | null) {
  const db = supabaseAdmin();
  const problems: string[] = [];
  const step = async (name: string, fn: () => Promise<unknown>) => {
    try { await fn(); } catch (e) { problems.push(`${name}: ${(e as Error).message.slice(0, 120)}`); }
  };
  if (restaurantId) {
    await db.from("restaurants").update({ status: "deleting" }).eq("id", restaurantId);
    const [{ data: sub }, { data: nums }, { data: s }] = await Promise.all([
      db.from("subscriptions").select("stripe_subscription_id").eq("restaurant_id", restaurantId).maybeSingle(),
      db.from("phone_numbers").select("twilio_sid,vapi_phone_number_id,status").eq("restaurant_id", restaurantId),
      db.from("restaurant_settings").select("vapi_assistant_id").eq("restaurant_id", restaurantId).maybeSingle(),
    ]);
    if (sub?.stripe_subscription_id && process.env.STRIPE_SECRET_KEY)
      await step("stripe", () => stripe().subscriptions.cancel(sub.stripe_subscription_id));
    for (const n of nums ?? []) {
      if (n.vapi_phone_number_id && process.env.VAPI_PRIVATE_KEY) await step("vapi-number", () => vapiApi.deletePhoneNumber(n.vapi_phone_number_id));
      if (n.twilio_sid && n.status !== "released" && process.env.TWILIO_AUTH_TOKEN) await step("twilio", () => releaseNumber(n.twilio_sid));
    }
    if (s?.vapi_assistant_id && process.env.VAPI_PRIVATE_KEY) await step("vapi-assistant", () => vapiApi.deleteAssistant(s.vapi_assistant_id));
    await step("recordings", async () => {
      const { data: files } = await db.storage.from("recordings").list(restaurantId, { limit: 1000 });
      if (files?.length) await db.storage.from("recordings").remove(files.map((f) => `${restaurantId}/${f.name}`));
    });
  }
  // GHL: contacts are created by your GHL workflows; the deletion event lets a workflow remove them.
  if (restaurantId) await step("ghl-event", async () => { await db.from("outbox_events").insert({ restaurant_id: null, type: "account.deleted", payload: { restaurant_id: restaurantId } }); });
  const { error } = await db.auth.admin.deleteUser(userId); // cascades: users -> restaurants -> everything
  if (error) throw error;
  await audit(restaurantId, "system", "account.deleted", { problems }); // no personal data
  return problems;
}
