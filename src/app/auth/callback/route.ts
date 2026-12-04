/** Email confirmation / password reset landing: exchanges the code for a session cookie. */
import { NextResponse } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { supabaseServer } from "@/lib/supabase/server";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const next = url.searchParams.get("next") ?? "/dashboard";
  const safeNext = next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard";
  const sb = await supabaseServer();
  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;
  const { error } = code
    ? await sb.auth.exchangeCodeForSession(code)
    : tokenHash && type
      ? await sb.auth.verifyOtp({ token_hash: tokenHash, type })
      : { error: new Error("missing code") };
  // Supabase already verified the e-mail before redirecting here. If the code exchange fails
  // (link opened in another browser/device than the signup), the address IS confirmed: just log in.
  return NextResponse.redirect(new URL(error ? `/login?confirmed=1&next=${encodeURIComponent(safeNext)}` : safeNext, url.origin));
}
