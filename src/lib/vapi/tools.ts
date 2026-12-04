/**
 * Tool handlers (SPEC §6.2). Called from /api/vapi/server for "tool-calls".
 * SECURITY: the restaurant is resolved from the call (assistant id / phone number id) by the server,
 * never from tool arguments. Every query filters by ctx.restaurant.id (service role bypasses RLS).
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { isOpenAt, localParts, nextOpening, weekSummary, zonedToUtc, DAY_LABEL_DE, type OpeningHours, type Closure } from "@/lib/domain/hours";
import { priceOrder, searchMenu, formatEuro, OrderError, type MenuItem, type RequestedItem } from "@/lib/domain/order";
import { checkSlot, alternatives } from "@/lib/domain/reservation";
import { toE164 } from "@/lib/domain/phone";
import { serviceAllowed } from "@/lib/domain/plans";
import { queueEvent } from "@/lib/ghl";

export type Ctx = {
  db: SupabaseClient;
  restaurant: Record<string, any> & { id: string; name: string; timezone: string };
  settings: Record<string, any>;
  subscription: Record<string, any> | null;
  callRowId: string | null;
  vapiCallId: string;
  callerPhone: string | null;
  isTest: boolean;
  controlUrl?: string;
  now?: Date;
};

type Result = { result: string } | { error: string };
const ok = (v: unknown): Result => ({ result: typeof v === "string" ? v : JSON.stringify(v) });
const fail = (message: string): Result => ({ error: message });

async function loadMenu(ctx: Ctx): Promise<MenuItem[]> {
  const { data, error } = await ctx.db
    .from("menus")
    .select("id,name,category,price_cents,options,tags,allergens,is_available")
    .eq("restaurant_id", ctx.restaurant.id)
    .order("sort_order");
  if (error) throw error;
  return (data ?? []) as MenuItem[];
}

function hoursOf(ctx: Ctx) {
  return {
    hours: (ctx.settings.opening_hours ?? {}) as OpeningHours,
    closures: (ctx.settings.special_closures ?? []) as Closure[],
    tz: ctx.restaurant.timezone || "Europe/Berlin",
  };
}

export const handlers: Record<string, (ctx: Ctx, args: any) => Promise<Result>> = {
  async get_menu(ctx, args) {
    const found = searchMenu(await loadMenu(ctx), { query: args?.query, category: args?.category, tags: args?.tags });
    if (!found.length) return ok({ items: [], hint: "Nothing matched. Ask what the caller would like or try a broader word." });
    return ok({ items: found });
  },

  async get_hours(ctx) {
    const { hours, closures, tz } = hoursOf(ctx);
    const now = ctx.now ?? new Date();
    const lp = localParts(now, tz);
    const st = isOpenAt(hours, closures, now, tz);
    const next = st.open ? null : nextOpening(hours, closures, now, tz);
    return ok({
      now_local: `${DAY_LABEL_DE[lp.day]} ${lp.isoDate} ${lp.hhmm}`,
      open_now: st.open,
      open_until: st.until ?? null,
      next_opening: next ? `${DAY_LABEL_DE[next.day]} ${next.date} ${next.at}` : null,
      week: weekSummary(hours),
      special_closures: closures,
    });
  },

  async get_location(ctx, args) {
    const { data: faqs } = await ctx.db
      .from("faqs")
      .select("question,answer")
      .eq("restaurant_id", ctx.restaurant.id)
      .order("sort_order");
    const r = ctx.restaurant;
    const topic = String(args?.topic ?? "").toLowerCase();
    const list = (faqs ?? []).filter((f) => !topic || `${f.question} ${f.answer}`.toLowerCase().includes(topic));
    return ok({
      address: [r.address_street, `${r.address_zip ?? ""} ${r.address_city ?? ""}`.trim()].filter(Boolean).join(", ") || null,
      faq: (list.length ? list : faqs ?? []).slice(0, 10),
    });
  },

  async create_order(ctx, args) {
    const s = ctx.settings;
    if (!s.orders_enabled) return fail("This restaurant does not take orders by phone. Offer to transfer.");
    const gate = serviceAllowed(ctx.subscription as any);
    if (!gate.allowed && !ctx.isTest) return fail("Orders by phone are paused right now. Offer to transfer to the restaurant.");
    const { hours, closures, tz } = hoursOf(ctx);
    const now = ctx.now ?? new Date();
    if (!isOpenAt(hours, closures, now, tz).open) return fail("The restaurant is closed right now, so no orders. Tell the opening hours (get_hours).");
    const name = String(args?.customer_name ?? "").trim().slice(0, 80);
    if (!name) return fail("Ask for the customer's name first.");
    const type = args?.type === "delivery" ? "delivery" : "pickup";

    let priced;
    try {
      priced = priceOrder(await loadMenu(ctx), (args?.items ?? []) as RequestedItem[], type, {
        pickup_enabled: s.pickup_enabled, delivery_enabled: s.delivery_enabled, delivery_zips: s.delivery_zips ?? [],
        delivery_min_order_cents: s.delivery_min_order_cents, delivery_fee_cents: s.delivery_fee_cents,
      }, args?.delivery_zip);
    } catch (e) {
      if (e instanceof OrderError) return fail(e.message);
      throw e;
    }
    if (type === "delivery" && !String(args?.delivery_street ?? "").trim()) return fail("Ask for street and house number.");

    const { data: num, error: numErr } = await ctx.db.rpc("next_order_number", { rid: ctx.restaurant.id, tz });
    if (numErr) throw numErr;
    const eta = new Date(now.getTime() + (s.pickup_lead_minutes ?? 20) * 60000 + (type === "delivery" ? 25 * 60000 : 0));
    const row = {
      restaurant_id: ctx.restaurant.id,
      order_number: num as string,
      call_id: ctx.callRowId,
      channel: "phone",
      customer_name: name,
      customer_phone: ctx.callerPhone,
      type,
      delivery_address: type === "delivery"
        ? { street: String(args.delivery_street).slice(0, 120), zip: String(args.delivery_zip), city: String(args.delivery_city ?? ctx.restaurant.address_city ?? "") }
        : null,
      items: priced.items,
      subtotal_cents: priced.subtotal_cents,
      delivery_fee_cents: priced.delivery_fee_cents,
      total_cents: priced.total_cents,
      notes: args?.notes ? String(args.notes).slice(0, 500) : null,
      language: args?.language ?? null,
      pickup_eta: eta.toISOString(),
    };
    const { data: order, error } = await ctx.db.from("orders").insert(row).select("id,order_number").single();
    if (error) throw error;
    if (!ctx.isTest) {
      await queueEvent(ctx.db, ctx.restaurant.id, "order.created", {
        order_id: order.id, order_number: order.order_number, restaurant_name: ctx.restaurant.name,
        whatsapp_notify_phone: ctx.restaurant.whatsapp_notify_phone, customer_name: name,
        items_text: priced.items.map((i) => `${i.qty}× ${i.name}${Object.values(i.options).length ? ` (${Object.values(i.options).join(", ")})` : ""}`).join(", "),
        total: formatEuro(priced.total_cents), type, eta_local: localParts(eta, tz).hhmm,
      });
    }
    const etaLocal = localParts(eta, tz).hhmm;
    return ok({
      order_number: order.order_number,
      total: formatEuro(priced.total_cents),
      ready_at_local: etaLocal,
      say: `Order ${order.order_number}, total ${formatEuro(priced.total_cents)}, ${type === "pickup" ? "ready for pickup" : "delivered"} around ${etaLocal}.`,
    });
  },

  async create_reservation(ctx, args) {
    const s = ctx.settings;
    if (!s.reservations_enabled) return fail("Reservations are not possible by phone. Offer to transfer.");
    const gate = serviceAllowed(ctx.subscription as any);
    if (!gate.allowed && !ctx.isTest) return fail("Reservations by phone are paused right now. Offer to transfer.");
    const name = String(args?.customer_name ?? "").trim().slice(0, 80);
    const party = Number(args?.party_size);
    if (!name) return fail("Ask for the name.");
    if (!Number.isInteger(party) || party < 1) return fail("Ask for the number of people.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(args?.date ?? "") || !/^\d{2}:\d{2}$/.test(args?.time ?? "")) return fail("Ask for a clear date and time.");
    const { hours, closures, tz } = hoursOf(ctx);
    const start = zonedToUtc(args.date, args.time, tz);
    const dayStart = zonedToUtc(args.date, "00:00", tz);
    const dayEnd = new Date(dayStart.getTime() + 36 * 3600000);
    const { data: existing, error } = await ctx.db
      .from("reservations")
      .select("starts_at,ends_at,party_size")
      .eq("restaurant_id", ctx.restaurant.id)
      .eq("status", "confirmed")
      .gte("ends_at", dayStart.toISOString())
      .lt("starts_at", dayEnd.toISOString());
    if (error) throw error;
    const bookings = (existing ?? []).map((b) => ({ starts_at: new Date(b.starts_at), ends_at: new Date(b.ends_at), party_size: b.party_size }));
    const params = {
      start, partySize: party, durationMin: s.reservation_duration_min, capacity: s.reservation_capacity_per_slot,
      bookings, hours, closures, timeZone: tz, now: ctx.now,
    };
    const res = checkSlot(params);
    if (!res.ok) {
      const alts = res.reason === "full" || res.reason === "closed" ? alternatives(params).map((d) => localParts(d, tz).hhmm) : [];
      const why = { past: "That time is in the past or too soon.", closed: "The restaurant is closed at that time.", full: "That time is fully booked.", too_big: "Group too large for phone booking, offer to transfer." }[res.reason];
      return ok({ confirmed: false, reason: why, alternatives_same_day: alts });
    }
    const { error: insErr } = await ctx.db.from("reservations").insert({
      restaurant_id: ctx.restaurant.id, call_id: ctx.callRowId, customer_name: name, customer_phone: ctx.callerPhone,
      party_size: party, starts_at: start.toISOString(), ends_at: res.end.toISOString(),
      notes: args?.notes ? String(args.notes).slice(0, 500) : null, language: args?.language ?? null,
    });
    if (insErr) throw insErr;
    if (!ctx.isTest) {
      await queueEvent(ctx.db, ctx.restaurant.id, "reservation.created", {
        restaurant_name: ctx.restaurant.name, whatsapp_notify_phone: ctx.restaurant.whatsapp_notify_phone,
        customer_name: name, party_size: party, date: args.date, time: args.time,
      });
    }
    return ok({ confirmed: true, date: args.date, time: args.time, party_size: party });
  },

  async check_order_status(ctx, args) {
    const num = String(args?.order_number ?? "").toUpperCase().replace(/\s+/g, "").replace(/^([A-G])(\d+)$/, "$1-$2");
    const { data } = await ctx.db
      .from("orders")
      .select("order_number,status,pickup_eta,customer_phone,type")
      .eq("restaurant_id", ctx.restaurant.id)
      .eq("order_number", num)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    // privacy: only reveal status to the same phone number that placed the order
    if (!data || (data.customer_phone && ctx.callerPhone && data.customer_phone !== ctx.callerPhone)) {
      return ok({ found: false, hint: "No order with this number for your phone. Offer to transfer." });
    }
    const label = { new: "received", accepted: "being prepared", ready: data.type === "pickup" ? "ready for pickup" : "on its way", completed: "completed", cancelled: "cancelled" }[data.status as string];
    return ok({ found: true, order_number: data.order_number, status: label, eta_local: data.pickup_eta ? localParts(new Date(data.pickup_eta), ctx.restaurant.timezone).hhmm : null });
  },

  async transfer_to_human(ctx, args) {
    const target = toE164(ctx.restaurant.human_phone);
    const { hours, closures, tz } = hoursOf(ctx);
    if (!target || !isOpenAt(hours, closures, ctx.now ?? new Date(), tz).open) {
      if (!ctx.isTest) {
        await queueEvent(ctx.db, ctx.restaurant.id, "callback.requested", {
          restaurant_name: ctx.restaurant.name, whatsapp_notify_phone: ctx.restaurant.whatsapp_notify_phone,
          caller_phone: ctx.callerPhone, reason: String(args?.reason ?? "").slice(0, 200),
        });
      }
      return ok("Nobody can take the call right now. Tell the caller the restaurant will call back, and take a short message.");
    }
    if (!ctx.controlUrl) return fail("Transfer not possible in this call. Take a message instead.");
    // documented in docs.vapi.ai/calls/call-dynamic-transfers: POST {type:"transfer"} to the live call controlUrl
    const r = await fetch(ctx.controlUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ type: "transfer", destination: { type: "number", number: target }, content: "Einen Moment, ich verbinde Sie." }),
    });
    if (!r.ok) return fail("Transfer failed. Take a message instead.");
    return ok("Transferring now.");
  },

  async send_sms_confirmation(ctx, args) {
    if (!ctx.callerPhone) return fail("The caller's number is hidden, so no SMS is possible.");
    if (ctx.isTest) return ok("Test call: SMS skipped.");
    const kind = args?.kind === "reservation" ? "reservation" : "order";
    // only items created in THIS call can be confirmed — never send arbitrary text
    const table = kind === "order" ? "orders" : "reservations";
    const { data } = await ctx.db.from(table).select("*").eq("restaurant_id", ctx.restaurant.id).eq("call_id", ctx.callRowId).order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (!data) return fail(`No ${kind} was created in this call.`);
    await queueEvent(ctx.db, ctx.restaurant.id, kind === "order" ? "sms.order_confirmation" : "sms.reservation_confirmation", {
      to: ctx.callerPhone, language: data.language ?? ctx.settings.primary_language, restaurant_name: ctx.restaurant.name,
      ...(kind === "order"
        ? { order_number: data.order_number, total: formatEuro(data.total_cents), eta_local: data.pickup_eta ? localParts(new Date(data.pickup_eta), ctx.restaurant.timezone).hhmm : "" }
        : { party_size: data.party_size, when_local: `${localParts(new Date(data.starts_at), ctx.restaurant.timezone).isoDate} ${localParts(new Date(data.starts_at), ctx.restaurant.timezone).hhmm}` }),
    });
    return ok("SMS will be sent in a moment.");
  },
};
