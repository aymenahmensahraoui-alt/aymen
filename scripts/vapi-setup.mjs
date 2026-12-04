// One-time: creates the 8 tools in your Vapi org and prints VAPI_TOOL_IDS.
// Usage: NEXT_PUBLIC_APP_URL=https://your-app.vercel.app VAPI_PRIVATE_KEY=... [VAPI_CREDENTIAL_ID=...] node --experimental-strip-types scripts/vapi-setup.mjs
import { toolDefinitions } from "../src/lib/vapi/config.ts";

const base = process.env.VAPI_API_URL ?? "https://api.vapi.ai";
const key = process.env.VAPI_PRIVATE_KEY;
const app = process.env.NEXT_PUBLIC_APP_URL;
if (!key || !app || app.includes("localhost")) {
  console.error("Set VAPI_PRIVATE_KEY and a PUBLIC NEXT_PUBLIC_APP_URL (Vapi cannot reach localhost; use your Vercel URL or an ngrok tunnel).");
  process.exit(1);
}
const ids = [];
for (const t of toolDefinitions(`${app}/api/vapi/server`, process.env.VAPI_CREDENTIAL_ID)) {
  const r = await fetch(`${base}/tool`, { method: "POST", headers: { authorization: `Bearer ${key}`, "content-type": "application/json" }, body: JSON.stringify(t) });
  const j = await r.json();
  if (!r.ok) { console.error(t.function.name, r.status, j); process.exit(1); }
  console.log("created", t.function.name, j.id);
  ids.push(j.id);
}
console.log(`\nVAPI_TOOL_IDS=${ids.join(",")}`);
