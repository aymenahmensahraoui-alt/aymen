/**
 * Central env access. Secrets live ONLY in .env.local / Vercel env — never in code or git.
 * `need()` throws a clear error the first time a missing secret is used (not at build time).
 */
export function need(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing env var ${name} — see .env.example`);
  return v;
}
export const env = {
  appUrl: () => process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
  supabaseUrl: () => need("NEXT_PUBLIC_SUPABASE_URL"),
  supabaseAnon: () => need("NEXT_PUBLIC_SUPABASE_ANON_KEY"),
  supabaseService: () => need("SUPABASE_SERVICE_ROLE_KEY"),
};
