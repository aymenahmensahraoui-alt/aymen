/**
 * Simulates a full phone call with Vapi-shaped messages against a real Supabase API.
 *   TEST_SUPABASE_URL=http://127.0.0.1:54321 TEST_SUPABASE_SERVICE_KEY=... npm test
 * Payload shapes follow docs.vapi.ai/server-url/events.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { handleVapiMessage } from "@/lib/vapi/server";
import { verifyVapiRequest, signForTest } from "@/lib/vapi/verify";
import { dispatchOutbox } from "@/lib/ghl";

const url = process.env.TEST_SUPABASE_URL;
const key = process.env.TEST_SUPABASE_SERVICE_KEY;
const d = url && key ? describe : describe.skip;

let db: SupabaseClient;
let userId = "";
let restId = "";
const PHONE_ID = "vapi-phone-" + randomUUID();
const CALL_ID = "vapi-call-" + randomUUID();
const CALLER = "+4915112345678";
let pizzaId = "";
let doenerId = "";

const allDay = { mon: [["00:00", "23:59"]], tue: [["00:00", "23:59"]], wed: [["00:00", "23:59"]], thu: [["00:00", "23:59"]], fri: [["00:00", "23:59"]], sat: [["00:00", "23:59"]], sun: [["00:00", "23:59"]] };

const base = () => ({
  call: { id: CALL_ID, type: "inboundPhoneCall", phoneNumberId: PHONE_ID, customer: { number: CALLER }, monitor: { controlUrl: "http://example.invalid/control" } },
  customer: { number: CALLER },
});
const tool = (name: string, args: unknown, id = randomUUID()) =>
  handleVapiMessage(db, { message: { type: "tool-calls", ...base(), toolCallList: [{ id, type: "function", function: { name, arguments: args } }] } });
const parse = (out: any) => {
  const r = out.results[0];
  return r.result ? JSON.parse(r.result.startsWith("{") ? r.result : JSON.stringify(r.result)) : { __error: r.error };
};

d("Vapi call flow (integration)", () => {
  beforeAll(async () => {
    db = createClient(url!, key!, { auth: { persistSession: false } });
    const { data: u, error: ue } = await db.auth.admin.createUser({ email: `it-${randomUUID()}@test.de`, password: "testtest123", email_confirm: true });
    if (ue) throw ue;
    userId = u.user!.id;
    const { data: r, error } = await db.from("restaurants").insert({
      owner_id: userId, name: "Pizzeria Test", address_street: "Hauptstr. 1", address_zip: "10115", address_city: "Berlin",
      human_phone: "+49301234567", whatsapp_notify_phone: "+4915100000000", status: "active",
    }).select("id").single();
    if (error) throw error;
    restId = r.id;
    await db.from("restaurant_settings").update({
      opening_hours: allDay, delivery_enabled: true, delivery_zips: ["10115"], delivery_min_order_cents: 1500, delivery_fee_cents: 250,
      reservation_capacity_per_slot: 10,
    }).eq("restaurant_id", restId);
    await db.from("phone_numbers").insert({ restaurant_id: restId, e164: "+4930" + Math.floor(Math.random() * 1e7), type: "purchased", vapi_phone_number_id: PHONE_ID, status: "active" });
    await db.from("subscriptions").insert({ restaurant_id: restId, status: "active", plan: "pro", included_minutes: 700 });
    const { data: m } = await db.from("menus").insert([
      { restaurant_id: restId, category: "Pizza", name: "Pizza Margherita", price_cents: 900, tags: ["vegetarian"], allergens: ["A", "G"],
        options: [{ name: "Größe", choices: [{ name: "normal" }, { name: "groß", price_delta_cents: 300 }] }] },
      { restaurant_id: restId, category: "Döner", name: "Döner Teller", price_cents: 1250, tags: ["halal"], allergens: [], options: [] },
    ]).select("id,name");
    if (!m) throw new Error("menu insert failed");
    pizzaId = m!.find((x) => x.name.startsWith("Pizza"))!.id;
    doenerId = m!.find((x) => x.name.startsWith("Döner"))!.id;
    await db.from("faqs").insert({ restaurant_id: restId, question: "Toilettencode?", answer: "Der Code ist 4711.", is_sensitive: true });
  });

  afterAll(async () => {
    if (userId) await db.auth.admin.deleteUser(userId); // cascades to all restaurant data
  });

  it("verifies HMAC signature and rejects tampering", () => {
    const body = JSON.stringify({ message: { type: "status-update" } });
    const h = new Headers(signForTest(body, "s3cret"));
    expect(verifyVapiRequest(h, body, "s3cret")).toBe(true);
    expect(verifyVapiRequest(h, body + " ", "s3cret")).toBe(false);
    expect(verifyVapiRequest(h, body, "other")).toBe(false);
    expect(verifyVapiRequest(new Headers({ authorization: "Bearer s3cret" }), body, "s3cret")).toBe(true);
    expect(verifyVapiRequest(new Headers(), body, undefined)).toBe(false);
    const old = new Headers(signForTest(body, "s3cret", Date.now() - 3600_000));
    expect(verifyVapiRequest(old, body, "s3cret")).toBe(false);
  });

  it("status-update creates the call row", async () => {
    await handleVapiMessage(db, { message: { type: "status-update", status: "in-progress", ...base() } });
    const { data } = await db.from("calls").select("caller_phone,status").eq("vapi_call_id", CALL_ID).single();
    expect(data).toMatchObject({ caller_phone: CALLER, status: "in_progress" });
  });

  it("get_menu finds dishes with server prices", async () => {
    const r = parse(await tool("get_menu", { query: "pizza" }));
    expect(r.items[0].id).toBe(pizzaId);
    expect(r.items[0].price).toMatch(/^9,00\s€$/);
  });

  it("get_hours says open", async () => {
    const r = parse(await tool("get_hours", {}));
    expect(r.open_now).toBe(true);
  });

  it("get_location answers FAQ (toilet code)", async () => {
    const r = parse(await tool("get_location", { topic: "toilette" }));
    expect(r.address).toContain("Hauptstr. 1");
    expect(JSON.stringify(r.faq)).toContain("4711");
  });

  it("create_order ignores any LLM price and computes it server-side", async () => {
    const r = parse(await tool("create_order", {
      customer_name: "Ali", type: "pickup", language: "tr",
      items: [{ menu_id: doenerId, qty: 2, price: 1 }, { menu_id: pizzaId, qty: 1, options: { Größe: "groß" } }],
    }));
    expect(r.total).toMatch(/^37,00\s€$/); // 2×12,50 + 12,00
    expect(r.order_number).toMatch(/^[A-G]-1\d\d$/);
    const { data } = await db.from("orders").select("total_cents,customer_phone,language,call_id").eq("order_number", r.order_number).eq("restaurant_id", restId).single();
    expect(data).toMatchObject({ total_cents: 3700, customer_phone: CALLER, language: "tr" });
    expect(data!.call_id).toBeTruthy();
  });

  it("create_order rejects delivery outside the area", async () => {
    const r = parse(await tool("create_order", { customer_name: "Ali", type: "delivery", language: "de", items: [{ menu_id: doenerId, qty: 2 }], delivery_street: "X 1", delivery_zip: "80331" }));
    expect(r.__error).toMatch(/80331/);
  });

  it("check_order_status works for the same caller only", async () => {
    const { data: o } = await db.from("orders").select("order_number").eq("restaurant_id", restId).limit(1).single();
    await db.from("orders").update({ status: "ready" }).eq("restaurant_id", restId).eq("order_number", o!.order_number);
    expect(parse(await tool("check_order_status", { order_number: o!.order_number })).status).toBe("ready for pickup");
    const other = await handleVapiMessage(db, { message: { type: "tool-calls", call: { ...base().call, id: "other-" + randomUUID(), customer: { number: "+4917000000000" } }, customer: { number: "+4917000000000" }, toolCallList: [{ id: "x", function: { name: "check_order_status", arguments: { order_number: o!.order_number } } }] } }) as any;
    expect(JSON.parse(other.results[0].result).found).toBe(false);
  });

  it("create_reservation books and then reports full with alternatives", async () => {
    const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    const ok = parse(await tool("create_reservation", { customer_name: "Anna", party_size: 8, date: tomorrow, time: "19:00", language: "de" }));
    expect(ok.confirmed).toBe(true);
    const full = parse(await tool("create_reservation", { customer_name: "Ben", party_size: 4, date: tomorrow, time: "19:00", language: "de" }));
    expect(full.confirmed).toBe(false);
    expect(full.alternatives_same_day.length).toBeGreaterThan(0);
  });

  it("send_sms_confirmation queues an SMS for this call's order", async () => {
    const r = await tool("send_sms_confirmation", { kind: "order" }) as any;
    expect(r.results[0].result).toMatch(/SMS/);
    const { data } = await db.from("outbox_events").select("type,payload").eq("restaurant_id", restId);
    const types = data!.map((x) => x.type);
    expect(types).toEqual(expect.arrayContaining(["order.created", "order.ready", "reservation.created", "sms.order_confirmation"]));
    expect(data!.find((x) => x.type === "sms.order_confirmation")!.payload.to).toBe(CALLER);
  });

  it("outbox dispatcher posts to GHL and marks sent; failures are retried", async () => {
    process.env.GHL_WEBHOOK_URL = "https://ghl.example/hook";
    const posted: any[] = [];
    const fakeOk = (async (_u: string, init: any) => { posted.push(JSON.parse(init.body)); return new Response("ok"); }) as any;
    const res = await dispatchOutbox(db, 100, fakeOk);
    expect(res.sent).toBeGreaterThanOrEqual(4);
    expect(posted.find((p) => p.event === "order.created")).toMatchObject({ restaurant_name: "Pizzeria Test", whatsapp_notify_phone: "+4915100000000" });
    await db.from("outbox_events").insert({ restaurant_id: restId, type: "order.created", payload: {} });
    const res2 = await dispatchOutbox(db, 100, (async () => new Response("down", { status: 503 })) as any);
    expect(res2.failed).toBe(1);
    const { data } = await db.from("outbox_events").select("status,attempts,last_error").eq("restaurant_id", restId).eq("status", "pending");
    expect(data![0]).toMatchObject({ attempts: 1, last_error: "GHL responded 503" });
  });

  it("end-of-call-report stores transcript, outcome, cost; duplicate is ignored", async () => {
    const report = {
      message: {
        type: "end-of-call-report", ...base(), endedReason: "customer-ended-call", cost: 0.42,
        startedAt: new Date(Date.now() - 125000).toISOString(), endedAt: new Date().toISOString(),
        artifact: { messages: [
          { role: "bot", message: "Hallo, hier ist Lena, die digitale KI-Assistentin.", secondsFromStart: 0 },
          { role: "user", message: "Merhaba, iki döner lütfen", secondsFromStart: 3 },
        ], recordingUrl: "https://example.invalid/rec.wav" },
      },
    };
    await handleVapiMessage(db, report);
    const { data: c } = await db.from("calls").select("id,status,outcome,duration_sec,cost_cents,detected_languages,recording_path").eq("vapi_call_id", CALL_ID).single();
    expect(c).toMatchObject({ status: "ended", outcome: "order", cost_cents: 42, recording_path: null });
    expect(c!.duration_sec).toBeGreaterThanOrEqual(124);
    expect(c!.detected_languages).toEqual(expect.arrayContaining(["tr", "de"]));
    const { data: t } = await db.from("call_transcripts").select("messages").eq("call_id", c!.id).single();
    expect(t!.messages).toHaveLength(2);
    expect((await handleVapiMessage(db, report)) as any).toMatchObject({ duplicate: true });
    const { data: s } = await db.from("subscriptions").select("used_minutes_period").eq("restaurant_id", restId).single();
    expect(Number(s!.used_minutes_period)).toBeCloseTo(c!.duration_sec / 60, 1);
  });

  it("assistant-request: unknown number -> error; paused subscription -> forwards to human", async () => {
    expect(await handleVapiMessage(db, { message: { type: "assistant-request", call: { phoneNumberId: "nope" } } })).toHaveProperty("error");
    await db.from("subscriptions").update({ status: "canceled" }).eq("restaurant_id", restId);
    expect(await handleVapiMessage(db, { message: { type: "assistant-request", call: { phoneNumberId: PHONE_ID } } }))
      .toEqual({ destination: { type: "number", number: "+49301234567" } });
  });

  it("canceled subscription: orders refused", async () => {
    const r = parse(await tool("create_order", { customer_name: "Ali", type: "pickup", language: "de", items: [{ menu_id: doenerId, qty: 1 }] }));
    expect(r.__error).toMatch(/paused/);
  });

  it("call for another restaurant's phone id never touches this restaurant", async () => {
    const out = await handleVapiMessage(db, { message: { type: "tool-calls", call: { id: "x", phoneNumberId: "foreign" }, toolCallList: [{ id: "1", function: { name: "get_menu", arguments: {} } }] } }) as any;
    expect(out.results[0].error).toMatch(/not found/);
  });
});
