/**
 * GoHighLevel integration (SPEC §7) via the transactional outbox.
 * 1) Business code calls queueEvent() -> row in outbox_events (never blocks a live call on GHL).
 * 2) /api/cron/outbox (every minute) calls dispatchOutbox() -> POST to a GHL Workflow "Inbound Webhook" trigger.
 * 3) The GHL workflow sends the WhatsApp/SMS. Message texts live in GHL (editable without deploy).
 *
 * Only documented-by-design pieces are used here: an HTTPS POST of JSON to the workflow webhook URL
 * that GHL shows you when you add the "Inbound Webhook" trigger. No GHL REST API calls in V1.
 * ⚠️ VERIFY in your GHL account: Inbound Webhook trigger availability (premium action?) and WhatsApp templates.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

export type EventType =
  | "order.created"
  | "order.ready"
  | "reservation.created"
  | "callback.requested"
  | "sms.order_confirmation"
  | "sms.reservation_confirmation";

export async function queueEvent(db: SupabaseClient, restaurantId: string, type: EventType, payload: Record<string, unknown>) {
  const { error } = await db.from("outbox_events").insert({ restaurant_id: restaurantId, type, payload });
  if (error) throw error;
}

/** Which GHL workflow webhook receives which event. One URL is enough: route by `event` inside GHL. */
function webhookUrlFor(type: string): string | undefined {
  const key = "GHL_WEBHOOK_" + type.toUpperCase().replace(/[^A-Z]/g, "_");
  return process.env[key] ?? process.env.GHL_WEBHOOK_URL;
}

const BACKOFF_MIN = [1, 5, 30, 120, 360];

export async function dispatchOutbox(db: SupabaseClient, limit = 50, fetchImpl: typeof fetch = fetch) {
  const { data: rows, error } = await db
    .from("outbox_events")
    .select("*")
    .eq("status", "pending")
    .lte("next_attempt_at", new Date().toISOString())
    .order("created_at")
    .limit(limit);
  if (error) throw error;
  let sent = 0;
  let failed = 0;
  for (const ev of rows ?? []) {
    const url = webhookUrlFor(ev.type);
    try {
      if (!url) throw new Error("GHL_WEBHOOK_URL not configured");
      const r = await fetchImpl(url, {
        method: "POST",
        headers: { "content-type": "application/json", ...(process.env.GHL_WEBHOOK_SECRET ? { "x-rv-secret": process.env.GHL_WEBHOOK_SECRET } : {}) },
        body: JSON.stringify({ event: ev.type, event_id: ev.id, restaurant_id: ev.restaurant_id, ...ev.payload }),
      });
      if (!r.ok) throw new Error(`GHL responded ${r.status}`);
      await db.from("outbox_events").update({ status: "sent", attempts: ev.attempts + 1, last_error: null }).eq("id", ev.id);
      sent++;
    } catch (e) {
      const attempts = ev.attempts + 1;
      const final = attempts >= BACKOFF_MIN.length;
      await db
        .from("outbox_events")
        .update({
          attempts,
          status: final ? "failed" : "pending",
          last_error: String((e as Error).message).slice(0, 300),
          next_attempt_at: new Date(Date.now() + BACKOFF_MIN[Math.min(attempts, BACKOFF_MIN.length - 1)] * 60000).toISOString(),
        })
        .eq("id", ev.id);
      failed++;
    }
  }
  return { processed: rows?.length ?? 0, sent, failed };
}
