/**
 * Minimal Vapi REST client (server-only). Endpoints used (docs.vapi.ai/api-reference):
 *   POST /assistant, PATCH /assistant/{id}, DELETE /assistant/{id}
 *   POST /phone-number  (provider "twilio": twilioPhoneNumber, twilioAccountSid, twilioAuthToken, assistantId)
 *   DELETE /phone-number/{id}
 * EU organisations use https://api.eu.vapi.ai (docs: phone-numbers/didww) -> set VAPI_API_URL.
 */
import "server-only";
import { need } from "@/lib/env";

const base = () => process.env.VAPI_API_URL ?? "https://api.vapi.ai";

async function vapi<T = any>(method: string, path: string, body?: unknown): Promise<T> {
  const r = await fetch(base() + path, {
    method,
    headers: { authorization: `Bearer ${need("VAPI_PRIVATE_KEY")}`, "content-type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!r.ok) throw new Error(`Vapi ${method} ${path} -> ${r.status} ${(await r.text()).slice(0, 300)}`);
  return r.status === 204 ? (undefined as T) : r.json();
}

export const vapiApi = {
  createAssistant: (a: unknown) => vapi<{ id: string }>("POST", "/assistant", a),
  updateAssistant: (id: string, a: unknown) => vapi("PATCH", `/assistant/${id}`, a),
  deleteAssistant: (id: string) => vapi("DELETE", `/assistant/${id}`),
  importTwilioNumber: (p: { number: string; assistantId?: string; name: string; serverUrl: string; credentialId?: string }) =>
    vapi<{ id: string }>("POST", "/phone-number", {
      provider: "twilio",
      number: p.number,
      twilioAccountSid: need("TWILIO_ACCOUNT_SID"),
      twilioAuthToken: need("TWILIO_AUTH_TOKEN"),
      name: p.name,
      ...(p.assistantId ? { assistantId: p.assistantId } : {}),
      server: { url: p.serverUrl, ...(p.credentialId ? { credentialId: p.credentialId } : {}) },
    }),
  deletePhoneNumber: (id: string) => vapi("DELETE", `/phone-number/${id}`),
  createTool: (t: unknown) => vapi<{ id: string }>("POST", "/tool", t),
};
