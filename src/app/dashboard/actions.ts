"use server";
/**
 * Server Actions for the restaurant dashboard.
 * They run AS THE LOGGED-IN USER (supabaseServer -> RLS). Only a few steps that need secrets
 * (Vapi sync, account deletion) use the admin client, always scoped to the user's own restaurant id.
 */
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { dispatchOutbox } from "@/lib/ghl";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getSession } from "@/lib/supabase/server";
import { supabaseAdmin, audit } from "@/lib/supabase/admin";
import { DAYS, isValidPeriod } from "@/lib/domain/hours";
import { toE164 } from "@/lib/domain/phone";
import { syncAssistant } from "@/lib/vapi/sync";
import { parseOptions } from "@/lib/domain/menu-options";

async function requireRestaurant() {
  const s = await getSession();
  if (!s.user) redirect("/login");
  if (!s.restaurant) redirect("/onboarding");
  return s as typeof s & { restaurant: NonNullable<typeof s.restaurant> };
}
const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const euroToCents = (v: string) => {
  const n = Number(v.replace(/\s|€/g, "").replace(",", "."));
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : NaN;
};
const vapiConfigured = () => Boolean(process.env.VAPI_PRIVATE_KEY && process.env.VAPI_TOOL_IDS);

async function trySync(restaurantId: string) {
  if (!vapiConfigured()) return;
  try {
    await syncAssistant(restaurantId);
  } catch (e) {
    console.error("[vapi sync]", (e as Error).message); // dashboard shows "not synced" state; retry on next save
  }
}

async function nextStep(restaurantId: string, current: number, done: number) {
  // only move forward
  if (current < done) {
    const s = await getSession();
    await s.sb.from("restaurants").update({ onboarding_step: done }).eq("id", restaurantId);
  }
}

/* ---------------- onboarding step 1: restaurant ---------------- */
const RestaurantSchema = z.object({
  name: z.string().min(1).max(120),
  address_street: z.string().max(120),
  address_zip: z.string().regex(/^\d{5}$/, "PLZ muss 5 Ziffern haben").or(z.literal("")),
  address_city: z.string().max(80),
  human_phone: z.string(),
  whatsapp_notify_phone: z.string(),
  contact_email: z.string().email().or(z.literal("")),
});

export async function saveRestaurant(formData: FormData) {
  const s = await getSession();
  if (!s.user) redirect("/login");
  const parsed = RestaurantSchema.safeParse(Object.fromEntries(["name", "address_street", "address_zip", "address_city", "human_phone", "whatsapp_notify_phone", "contact_email"].map((k) => [k, str(formData, k)])));
  if (!parsed.success) redirect(`${str(formData, "back") || "/onboarding?step=1"}&error=${encodeURIComponent(parsed.error.issues[0].message)}`);
  const v = parsed.data;
  const row = {
    ...v,
    human_phone: toE164(v.human_phone),
    whatsapp_notify_phone: toE164(v.whatsapp_notify_phone),
    contact_email: v.contact_email || s.user.email,
  };
  if (s.restaurant) {
    await s.sb.from("restaurants").update(row).eq("id", s.restaurant.id);
    await nextStep(s.restaurant.id, s.restaurant.onboarding_step, 1);
    await trySync(s.restaurant.id);
  } else {
    const { data, error } = await s.sb.from("restaurants").insert({ ...row, owner_id: s.user.id }).select("id").single();
    if (error) throw error;
    await s.sb.from("restaurants").update({ onboarding_step: 1 }).eq("id", data.id);
    await audit(data.id, `user:${s.user.id}`, "restaurant.created");
  }
  revalidatePath("/", "layout");
  const next = str(formData, "next");
  if (next) redirect(next);
}

/* ---------------- step 2: hours + services ---------------- */
export async function saveHours(formData: FormData) {
  const { sb, restaurant } = await requireRestaurant();
  const hours: Record<string, [string, string][]> = {};
  for (const d of DAYS) {
    if (formData.get(`${d}_closed`)) { hours[d] = []; continue; }
    const ps: [string, string][] = [];
    for (const i of [1, 2]) {
      const p: [string, string] = [str(formData, `${d}_from${i}`), str(formData, `${d}_to${i}`)];
      if (p[0] && p[1] && isValidPeriod(p)) ps.push(p);
    }
    hours[d] = ps;
  }
  const closures = str(formData, "closures")
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const m = l.match(/^(\d{4}-\d{2}-\d{2})\s*(.*)$/);
      return m ? { date: m[1], note: m[2] } : null;
    })
    .filter(Boolean);
  await sb.from("restaurant_settings").update({ opening_hours: hours, special_closures: closures }).eq("restaurant_id", restaurant.id);
  await nextStep(restaurant.id, restaurant.onboarding_step, 2);
  revalidatePath("/dashboard", "layout");
  const next = str(formData, "next");
  if (next) redirect(next);
}

export async function saveServices(formData: FormData) {
  const { sb, restaurant } = await requireRestaurant();
  const zips = str(formData, "delivery_zips").split(/[\s,;]+/).filter((z) => /^\d{5}$/.test(z));
  const min = euroToCents(str(formData, "delivery_min") || "0");
  const fee = euroToCents(str(formData, "delivery_fee") || "0");
  await sb.from("restaurant_settings").update({
    orders_enabled: !!formData.get("orders_enabled"),
    pickup_enabled: !!formData.get("pickup_enabled"),
    delivery_enabled: !!formData.get("delivery_enabled"),
    delivery_zips: zips,
    delivery_min_order_cents: Number.isNaN(min) ? 0 : min,
    delivery_fee_cents: Number.isNaN(fee) ? 0 : fee,
    pickup_lead_minutes: Math.min(240, Math.max(0, Number(str(formData, "pickup_lead_minutes")) || 20)),
    reservations_enabled: !!formData.get("reservations_enabled"),
    reservation_capacity_per_slot: Math.max(0, Number(str(formData, "capacity")) || 0),
    reservation_duration_min: Math.min(600, Math.max(15, Number(str(formData, "duration")) || 90)),
  }).eq("restaurant_id", restaurant.id);
  await trySync(restaurant.id);
  revalidatePath("/dashboard", "layout");
}

/* ---------------- step 3: menu ---------------- */
export async function saveMenuItem(formData: FormData) {
  const { sb, restaurant } = await requireRestaurant();
  const price = euroToCents(str(formData, "price"));
  const name = str(formData, "name");
  const back = str(formData, "back") || "/dashboard/menu";
  if (!name || Number.isNaN(price)) redirect(`${back}${back.includes("?") ? "&" : "?"}error=${encodeURIComponent("Name und gültiger Preis sind Pflicht.")}`);
  const row = {
    restaurant_id: restaurant.id,
    name,
    category: str(formData, "category") || "Allgemein",
    description: str(formData, "description") || null,
    price_cents: price,
    tags: formData.getAll("tags").map(String),
    allergens: str(formData, "allergens").toUpperCase().split(/[\s,]+/).filter((a) => /^[A-N]$/.test(a)),
    options: parseOptions(str(formData, "options")),
    is_available: true,
  };
  const id = str(formData, "id");
  if (id) await sb.from("menus").update(row).eq("id", id).eq("restaurant_id", restaurant.id);
  else await sb.from("menus").insert(row);
  await nextStep(restaurant.id, restaurant.onboarding_step, 3);
  revalidatePath("/dashboard/menu");
  revalidatePath("/onboarding");
}

export async function toggleMenuItem(formData: FormData) {
  const { sb, restaurant } = await requireRestaurant();
  await sb.from("menus").update({ is_available: str(formData, "available") === "1" }).eq("id", str(formData, "id")).eq("restaurant_id", restaurant.id);
  revalidatePath("/dashboard/menu");
}
export async function deleteMenuItem(formData: FormData) {
  const { sb, restaurant } = await requireRestaurant();
  await sb.from("menus").delete().eq("id", str(formData, "id")).eq("restaurant_id", restaurant.id);
  revalidatePath("/dashboard/menu");
  revalidatePath("/onboarding");
}

/* ---------------- FAQ ---------------- */
export async function saveFaq(formData: FormData) {
  const { sb, restaurant } = await requireRestaurant();
  const q = str(formData, "question");
  const a = str(formData, "answer");
  if (!q || !a) return;
  await sb.from("faqs").insert({ restaurant_id: restaurant.id, question: q, answer: a, is_sensitive: !!formData.get("is_sensitive") });
  revalidatePath("/dashboard/faq");
}
export async function deleteFaq(formData: FormData) {
  const { sb, restaurant } = await requireRestaurant();
  await sb.from("faqs").delete().eq("id", str(formData, "id")).eq("restaurant_id", restaurant.id);
  revalidatePath("/dashboard/faq");
}

/* ---------------- step 4: voice ---------------- */
export async function saveVoice(formData: FormData) {
  const { sb, restaurant } = await requireRestaurant();
  const langs = formData.getAll("languages").map(String).filter((l) => ["de", "en", "fr", "ar", "tr"].includes(l));
  const primary = str(formData, "primary_language") || "de";
  await sb.from("restaurant_settings").update({
    voice_id: str(formData, "voice_id") || null,
    agent_name: (str(formData, "agent_name") || "Lena").slice(0, 30),
    primary_language: primary,
    enabled_languages: Array.from(new Set([primary, ...langs])),
    greeting_template: str(formData, "greeting") || null,
  }).eq("restaurant_id", restaurant.id);
  await nextStep(restaurant.id, restaurant.onboarding_step, 4);
  await trySync(restaurant.id);
  revalidatePath("/dashboard", "layout");
  const next = str(formData, "next");
  if (next) redirect(next);
}

export async function finishTestStep() {
  const { restaurant } = await requireRestaurant();
  await nextStep(restaurant.id, restaurant.onboarding_step, 5);
  redirect("/dashboard/billing?welcome=1");
}

/* ---------------- privacy ---------------- */
export async function savePrivacy(formData: FormData) {
  const { sb, restaurant } = await requireRestaurant();
  const clamp = (v: string, lo: number, hi: number, d: number) => Math.min(hi, Math.max(lo, Number(v) || d));
  await sb.from("restaurant_settings").update({
    recording_enabled: !!formData.get("recording_enabled"),
    transcript_retention_days: clamp(str(formData, "transcript_days"), 1, 730, 90),
    recording_retention_days: clamp(str(formData, "recording_days"), 1, 365, 30),
    data_retention_days: clamp(str(formData, "data_days"), 30, 3650, 365),
  }).eq("restaurant_id", restaurant.id);
  await trySync(restaurant.id); // recording flag lives in the Vapi assistant (artifactPlan)
  await audit(restaurant.id, "user", "privacy.updated");
  revalidatePath("/dashboard/settings/privacy");
}

/* ---------------- orders / reservations ---------------- */
export async function setOrderStatus(formData: FormData) {
  const { sb, restaurant } = await requireRestaurant();
  const status = z.enum(["new", "accepted", "ready", "completed", "cancelled"]).parse(str(formData, "status"));
  await sb.from("orders").update({ status }).eq("id", str(formData, "id")).eq("restaurant_id", restaurant.id);
  if (status === "ready") after(() => dispatchOutbox(supabaseAdmin()).catch(() => {})); // "Ihre Bestellung ist fertig" SMS
  revalidatePath("/dashboard/orders");
}
export async function setReservationStatus(formData: FormData) {
  const { sb, restaurant } = await requireRestaurant();
  const status = z.enum(["confirmed", "cancelled", "no_show", "seated"]).parse(str(formData, "status"));
  await sb.from("reservations").update({ status }).eq("id", str(formData, "id")).eq("restaurant_id", restaurant.id);
  revalidatePath("/dashboard/reservations");
}

/* ---------------- phone number request ---------------- */
export async function requestNumber(formData: FormData) {
  const { sb, restaurant } = await requireRestaurant();
  const admin = supabaseAdmin();
  const { data: existing } = await admin.from("phone_numbers").select("id").eq("restaurant_id", restaurant.id).neq("status", "released").limit(1);
  if (existing?.length) redirect("/dashboard/settings/phone");
  const mode = str(formData, "mode") === "forwarding" ? "forwarding" : "purchase";
  await admin.from("phone_numbers").insert({
    restaurant_id: restaurant.id,
    type: mode === "forwarding" ? "forwarding_target" : "purchased",
    status: "pending_regulatory",
    request: {
      mode,
      area_code: str(formData, "area_code").replace(/\D/g, "").replace(/^0+/, "").slice(0, 6),
      operator: str(formData, "operator") || null,
      address: { street: str(formData, "street"), zip: str(formData, "zip"), city: str(formData, "city"), business: str(formData, "business") },
      requested_at: new Date().toISOString(),
    },
  });
  await audit(restaurant.id, "user", "number.requested", { mode });
  void sb;
  revalidatePath("/dashboard/settings/phone");
}

/* ---------------- GDPR ---------------- */
export async function deleteCallerData(formData: FormData) {
  const { sb, restaurant } = await requireRestaurant();
  const phone = toE164(str(formData, "phone"));
  if (!phone) redirect("/dashboard/settings/privacy?error=Telefonnummer%20ungültig");
  // RLS: only the owner's own rows can be deleted
  const [o, r, c] = await Promise.all([
    sb.from("orders").delete({ count: "exact" }).eq("restaurant_id", restaurant.id).eq("customer_phone", phone),
    sb.from("reservations").delete({ count: "exact" }).eq("restaurant_id", restaurant.id).eq("customer_phone", phone),
    sb.from("calls").delete({ count: "exact" }).eq("restaurant_id", restaurant.id).eq("caller_phone", phone),
  ]);
  await audit(restaurant.id, "user", "gdpr.caller_deleted", { orders: o.count, reservations: r.count, calls: c.count });
  redirect(`/dashboard/settings/privacy?deleted=${(o.count ?? 0) + (r.count ?? 0) + (c.count ?? 0)}`);
}
