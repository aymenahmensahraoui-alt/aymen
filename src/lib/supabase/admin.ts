import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { env } from "@/lib/env";

/**
 * Service-role client — BYPASSES RLS. Only for webhooks, cron and trusted server code.
 * RULE: every query made with it must filter by restaurant_id explicitly.
 */
// untyped schema on purpose (no generated types yet): run `supabase gen types` later for full typing
let cached: SupabaseClient<any, "public", any> | null = null;
export function supabaseAdmin(): SupabaseClient<any, "public", any> {
  cached ??= createClient<any, "public", any>(env.supabaseUrl(), env.supabaseService(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return cached;
}

export async function audit(restaurantId: string | null, actor: string, action: string, meta: Record<string, unknown> = {}) {
  await supabaseAdmin().from("audit_logs").insert({ restaurant_id: restaurantId, actor, action, meta });
}
