import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { env } from "@/lib/env";

/** Server Components / Route Handlers acting AS the logged-in user (RLS applies). */
export async function supabaseServer() {
  const store = await cookies();
  return createServerClient(env.supabaseUrl(), env.supabaseAnon(), {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          // called from a Server Component: cookies are read-only there; middleware refreshes them.
        }
      },
    },
  });
}

/** Current user + their restaurant (or nulls). */
export async function getSession() {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return { sb, user: null, restaurant: null, profile: null } as const;
  const [{ data: restaurant }, { data: profile }] = await Promise.all([
    sb.from("restaurants").select("*").eq("owner_id", user.id).maybeSingle(),
    sb.from("users").select("*").eq("id", user.id).maybeSingle(),
  ]);
  return { sb, user, restaurant, profile } as const;
}
