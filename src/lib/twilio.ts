/**
 * Twilio REST (server-only), plain fetch + Basic auth, API version 2010-04-01.
 *   GET  /Accounts/{Sid}/AvailablePhoneNumbers/DE/Local.json?Contains=...   search
 *   POST /Accounts/{Sid}/IncomingPhoneNumbers.json  PhoneNumber, BundleSid, AddressSid   buy
 *   DELETE /Accounts/{Sid}/IncomingPhoneNumbers/{PNsid}.json                             release
 * ⚠️ VERIFY (Twilio docs "Regulatory Compliance -> Germany"): German local numbers require a
 * Regulatory Bundle + Address. V1: the admin creates the bundle in the Twilio console, then buys
 * the number from our admin page with that BundleSid/AddressSid.
 */
import "server-only";
import { need } from "@/lib/env";

const api = () => `https://api.twilio.com/2010-04-01/Accounts/${need("TWILIO_ACCOUNT_SID")}`;
const auth = () => "Basic " + Buffer.from(`${need("TWILIO_ACCOUNT_SID")}:${need("TWILIO_AUTH_TOKEN")}`).toString("base64");

async function tw(method: string, path: string, form?: Record<string, string>) {
  const r = await fetch(api() + path, {
    method,
    headers: { authorization: auth(), ...(form ? { "content-type": "application/x-www-form-urlencoded" } : {}) },
    body: form ? new URLSearchParams(form) : undefined,
  });
  if (!r.ok) throw new Error(`Twilio ${method} ${path} -> ${r.status} ${(await r.text()).slice(0, 300)}`);
  return r.status === 204 ? null : r.json();
}

/** areaCode like "030" -> search numbers containing +4930... */
export async function searchGermanNumbers(areaCode: string, limit = 10) {
  const digits = areaCode.replace(/\D/g, "").replace(/^0/, "");
  const q = new URLSearchParams({ Contains: `+49${digits}*`, VoiceEnabled: "true", PageSize: String(limit) });
  const data = await tw("GET", `/AvailablePhoneNumbers/DE/Local.json?${q}`);
  return (data?.available_phone_numbers ?? []).map((n: any) => ({ e164: n.phone_number as string, locality: n.locality as string | null }));
}

export async function buyNumber(e164: string, bundleSid: string, addressSid: string) {
  const n = await tw("POST", `/IncomingPhoneNumbers.json`, { PhoneNumber: e164, BundleSid: bundleSid, AddressSid: addressSid });
  return { sid: n.sid as string, e164: n.phone_number as string };
}

export async function releaseNumber(sid: string) {
  await tw("DELETE", `/IncomingPhoneNumbers/${sid}.json`);
}
