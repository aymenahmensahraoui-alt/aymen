/**
 * Handles every Vapi server message (SPEC §6.3). Kept framework-free so tests can call it directly.
 * Shapes verified in docs.vapi.ai/server-url/events (Dec 2026):
 *  - body = { message: { type, call, ... } }
 *  - tool-calls: message.toolCallList[] = { id, function: { name, arguments(object) } }
 *      response { results: [{ toolCallId, name, result | error }] } (flat strings)
 *  - assistant-request: respond { assistantId } | { assistant } | { destination } | { error } within 7.5 s
 *  - end-of-call-report: message.artifact.{messages,transcript,recordingUrl}, message.cost (USD),
 *      startedAt/endedAt, endedReason, message.customer.number. Sent once, no retry by default.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { handlers, type Ctx } from "./tools";
import { serviceAllowed } from "@/lib/domain/plans";
import { toE164 } from "@/lib/domain/phone";

type Msg = Record<string, any>;

export async function resolveRestaurant(db: SupabaseClient, msg: Msg) {
  const call = msg.call ?? {};
  const assistantId: string | undefined = call.assistantId ?? msg.assistant?.id;
  const phoneNumberId: string | undefined = call.phoneNumberId ?? msg.phoneNumber?.id;
  let restaurantId: string | null = null;
  let phoneRowId: string | null = null;

  if (phoneNumberId) {
    const { data } = await db.from("phone_numbers").select("id,restaurant_id").eq("vapi_phone_number_id", phoneNumberId).neq("status", "released").maybeSingle();
    if (data) { restaurantId = data.restaurant_id; phoneRowId = data.id; }
  }
  if (!restaurantId && assistantId) {
    const { data } = await db.from("restaurant_settings").select("restaurant_id").eq("vapi_assistant_id", assistantId).maybeSingle();
    if (data) restaurantId = data.restaurant_id;
  }
  if (!restaurantId) return null;

  const [{ data: restaurant }, { data: settings }, { data: subscription }] = await Promise.all([
    db.from("restaurants").select("*").eq("id", restaurantId).single(),
    db.from("restaurant_settings").select("*").eq("restaurant_id", restaurantId).single(),
    db.from("subscriptions").select("*").eq("restaurant_id", restaurantId).maybeSingle(),
  ]);
  if (!restaurant || !settings) return null;
  return { restaurant, settings, subscription, phoneRowId };
}

function callerOf(msg: Msg): string | null {
  return toE164(msg.customer?.number ?? msg.call?.customer?.number ?? null);
}
function isWebCall(msg: Msg) {
  return msg.call?.type === "webCall";
}

async function ensureCallRow(db: SupabaseClient, msg: Msg, r: NonNullable<Awaited<ReturnType<typeof resolveRestaurant>>>) {
  const vapiCallId: string = msg.call?.id;
  const { data: existing } = await db.from("calls").select("id").eq("vapi_call_id", vapiCallId).maybeSingle();
  if (existing) return existing.id as string;
  const { data, error } = await db
    .from("calls")
    .upsert(
      {
        restaurant_id: r.restaurant.id,
        vapi_call_id: vapiCallId,
        phone_number_id: r.phoneRowId,
        caller_phone: callerOf(msg),
        direction: isWebCall(msg) ? "web" : "inbound",
        is_test: isWebCall(msg),
        status: "in_progress",
        started_at: msg.call?.startedAt ?? new Date().toISOString(),
      },
      { onConflict: "vapi_call_id" },
    )
    .select("id")
    .single();
  if (error) throw error;
  return data.id as string;
}

/** Simple language guess from transcript text (only for the statistics, never for logic). */
export function guessLanguages(text: string): string[] {
  const out = new Set<string>();
  if (/[؀-ۿ]/.test(text)) out.add("ar");
  if (/[ğışĞİŞ]|\b(merhaba|teşekkür|lütfen|evet)\b/i.test(text)) out.add("tr");
  if (/\b(bonjour|merci|s'il vous plaît|oui)\b/i.test(text)) out.add("fr");
  if (/\b(hello|thanks|please|yes|order)\b/i.test(text)) out.add("en");
  if (/\b(hallo|danke|bitte|ja|bestellen|tisch)\b/i.test(text) || /[äöüß]/i.test(text)) out.add("de");
  return [...out];
}

const OPT_OUT = /(ohne aufnahme|nicht aufnehmen|no recording|don'?t record|sans enregistrement|بدون تسجيل|kayıtsız|kaydetme)/i;

export async function handleVapiMessage(db: SupabaseClient, body: Msg, opts: { storeRecording?: (path: string, url: string) => Promise<boolean> } = {}) {
  const msg: Msg = body?.message ?? {};
  const type: string = msg.type;

  if (type === "assistant-request") {
    const r = await resolveRestaurant(db, msg);
    if (!r) return { error: "Diese Nummer ist nicht eingerichtet." };
    const gate = serviceAllowed(r.subscription as any);
    if (!gate.allowed) {
      const human = toE164(r.restaurant.human_phone);
      return human ? { destination: { type: "number", number: human } } : { error: "Der Telefonservice ist pausiert." };
    }
    if (!r.settings.vapi_assistant_id) return { error: "Assistent noch nicht eingerichtet." };
    return { assistantId: r.settings.vapi_assistant_id };
  }

  if (type === "tool-calls") {
    const list: any[] = msg.toolCallList ?? msg.toolWithToolCallList?.map((t: any) => t.toolCall) ?? [];
    const r = await resolveRestaurant(db, msg);
    if (!r) return { results: list.map((tc) => ({ toolCallId: tc.id, name: tc.function?.name, error: "Restaurant not found for this call." })) };
    const callRowId = await ensureCallRow(db, msg, r);
    const ctx: Ctx = {
      db, restaurant: r.restaurant, settings: r.settings, subscription: r.subscription, callRowId,
      vapiCallId: msg.call?.id, callerPhone: callerOf(msg), isTest: isWebCall(msg), controlUrl: msg.call?.monitor?.controlUrl,
    };
    const results = [];
    for (const tc of list) {
      const name: string = tc.function?.name;
      let args = tc.function?.arguments ?? {};
      if (typeof args === "string") { try { args = JSON.parse(args); } catch { args = {}; } }
      const h = handlers[name];
      try {
        const out = h ? await h(ctx, args) : { error: `Unknown tool ${name}` };
        results.push({ toolCallId: tc.id, name, ...out });
      } catch (e) {
        console.error("[vapi tool error]", name, (e as Error).message);
        results.push({ toolCallId: tc.id, name, error: "Technical problem. Apologize and offer to transfer." });
      }
    }
    return { results };
  }

  if (type === "status-update") {
    const r = await resolveRestaurant(db, msg);
    if (!r) return { ok: true };
    if (msg.status === "in-progress" || msg.status === "ringing") await ensureCallRow(db, msg, r);
    return { ok: true };
  }

  if (type === "end-of-call-report") {
    const r = await resolveRestaurant(db, msg);
    if (!r) return { ok: true };
    const callRowId = await ensureCallRow(db, msg, r);
    const { data: current } = await db.from("calls").select("status").eq("id", callRowId).single();
    if (current?.status === "ended") return { ok: true, duplicate: true }; // idempotent

    const art = msg.artifact ?? {};
    const messages = (art.messages ?? [])
      .filter((m: any) => ["user", "bot", "assistant"].includes(m.role) && m.message)
      .map((m: any) => ({ role: m.role === "user" ? "caller" : "agent", text: String(m.message), t: m.secondsFromStart ?? null }));
    const fullText = messages.map((m: any) => m.text).join(" ") || String(art.transcript ?? "");
    const startedAt = msg.startedAt ?? msg.call?.startedAt ?? null;
    const endedAt = msg.endedAt ?? new Date().toISOString();
    const duration = startedAt ? Math.max(0, Math.round((Date.parse(endedAt) - Date.parse(startedAt)) / 1000)) : (msg.durationSeconds ?? null);

    const [{ count: orders }, { count: resv }] = await Promise.all([
      db.from("orders").select("id", { count: "exact", head: true }).eq("restaurant_id", r.restaurant.id).eq("call_id", callRowId),
      db.from("reservations").select("id", { count: "exact", head: true }).eq("restaurant_id", r.restaurant.id).eq("call_id", callRowId),
    ]);
    const reason = String(msg.endedReason ?? "");
    const outcome = orders ? "order" : resv ? "reservation" : /forward|transfer/.test(reason) ? "transfer" : /error|fault|failed/.test(reason) ? "failed" : (duration ?? 0) < 10 ? "abandoned" : "info";

    let recordingPath: string | null = null;
    const recUrl = art.recordingUrl ?? art.recording?.mono?.combinedUrl;
    if (r.settings.recording_enabled && recUrl && !OPT_OUT.test(fullText) && opts.storeRecording) {
      const path = `${r.restaurant.id}/${callRowId}.wav`;
      if (await opts.storeRecording(path, recUrl)) recordingPath = path;
    }

    await db.from("calls").update({
      status: "ended",
      ended_at: endedAt,
      started_at: startedAt,
      duration_sec: duration,
      ended_reason: reason.slice(0, 120),
      outcome,
      summary: (msg.analysis?.summary ?? null)?.slice?.(0, 2000) ?? null,
      cost_cents: typeof msg.cost === "number" ? Math.round(msg.cost * 100) : null,
      detected_languages: guessLanguages(fullText),
      recording_path: recordingPath,
    }).eq("id", callRowId);

    if (messages.length || art.transcript) {
      await db.from("call_transcripts").upsert(
        { call_id: callRowId, restaurant_id: r.restaurant.id, messages: messages.length ? messages : [{ role: "transcript", text: String(art.transcript) }] },
        { onConflict: "call_id" },
      );
    }
    return { ok: true };
  }

  return { ok: true }; // informational messages need no body
}
