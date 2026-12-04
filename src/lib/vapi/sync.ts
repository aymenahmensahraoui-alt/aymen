/** Creates or updates the restaurant's saved Vapi assistant from DB settings. */
import "server-only";
import { supabaseAdmin, audit } from "@/lib/supabase/admin";
import { buildAssistant, type LangCode } from "./config";
import { vapiApi } from "./api";
import { env, need } from "@/lib/env";

export function serverUrl() {
  return `${env.appUrl()}/api/vapi/server`;
}

export async function syncAssistant(restaurantId: string) {
  const db = supabaseAdmin();
  const [{ data: restaurant }, { data: settings }] = await Promise.all([
    db.from("restaurants").select("*").eq("id", restaurantId).single(),
    db.from("restaurant_settings").select("*, voices(*)").eq("restaurant_id", restaurantId).single(),
  ]);
  if (!restaurant || !settings) throw new Error("restaurant not found");
  const voice = (settings as any).voices;
  if (!voice) throw new Error("no voice selected");
  const config = buildAssistant({
    restaurant: restaurant as any,
    settings: { ...(settings as any), primary_language: settings.primary_language as LangCode },
    voice,
    serverUrl: serverUrl(),
    credentialId: process.env.VAPI_CREDENTIAL_ID,
    toolIds: need("VAPI_TOOL_IDS").split(",").map((s) => s.trim()).filter(Boolean),
  });
  let id = settings.vapi_assistant_id as string | null;
  if (id) {
    await vapiApi.updateAssistant(id, config);
  } else {
    id = (await vapiApi.createAssistant(config)).id;
    await db.from("restaurant_settings").update({ vapi_assistant_id: id } as never).eq("restaurant_id", restaurantId);
  }
  await audit(restaurantId, "system", "vapi.assistant_synced");
  return id;
}
