"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/supabase/server";
import { supabaseAdmin, audit } from "@/lib/supabase/admin";
import { buyNumber, searchGermanNumbers } from "@/lib/twilio";
import { vapiApi } from "@/lib/vapi/api";
import { serverUrl, syncAssistant } from "@/lib/vapi/sync";

async function requireAdmin() {
  const s = await getSession();
  if (!s.user || s.profile?.role !== "admin") redirect("/dashboard");
  return s;
}

/** Admin buys the requested number (after creating the Regulatory Bundle in the Twilio console) and connects it to Vapi. */
export async function provisionNumber(formData: FormData) {
  await requireAdmin();
  const db = supabaseAdmin();
  const id = String(formData.get("id"));
  const { data: row } = await db.from("phone_numbers").select("*").eq("id", id).single();
  if (!row) return;
  try {
    let e164 = String(formData.get("e164") ?? "").trim();
    if (!e164) {
      const found = await searchGermanNumbers(row.request?.area_code ?? "30", 1);
      if (!found.length) throw new Error("Keine Nummer in dieser Vorwahl verfügbar");
      e164 = found[0].e164;
    }
    const bought = await buyNumber(e164, String(formData.get("bundle_sid")), String(formData.get("address_sid")));
    const assistantId = await syncAssistant(row.restaurant_id);
    const vapiNum = await vapiApi.importTwilioNumber({ number: bought.e164, assistantId, name: `rv-${row.restaurant_id.slice(0, 8)}`, serverUrl: serverUrl(), credentialId: process.env.VAPI_CREDENTIAL_ID });
    await db.from("phone_numbers").update({ e164: bought.e164, twilio_sid: bought.sid, twilio_bundle_sid: String(formData.get("bundle_sid")), vapi_phone_number_id: vapiNum.id, status: "active" }).eq("id", id);
    await audit(row.restaurant_id, "admin", "number.provisioned");
  } catch (e) {
    await db.from("phone_numbers").update({ request: { ...row.request, last_error: (e as Error).message.slice(0, 300) } }).eq("id", id);
  }
  revalidatePath("/admin");
}

export async function setSuspended(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id"));
  await supabaseAdmin().from("restaurants").update({ status: formData.get("suspend") === "1" ? "suspended" : "active" }).eq("id", id);
  await audit(id, "admin", "restaurant.status_changed");
  revalidatePath("/admin");
}
