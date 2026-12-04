"use client";
import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/client";
import { Button, Field, Input, Notice } from "@/components/ui";

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    const { error } = await supabaseBrowser().auth.signInWithPassword({ email: String(f.get("email")).trim().toLowerCase(), password: String(f.get("password")) });
    setBusy(false);
    if (error) {
      // show the real reason (codes from Supabase Auth) instead of one generic sentence
      const byCode: Record<string, string> = {
        invalid_credentials: "Passwort falsch (oder kein Konto mit dieser E-Mail). Tipp: „Passwort vergessen?“ nutzen.",
        email_not_confirmed: "Bitte zuerst den Link in der Bestätigungs-E-Mail öffnen.",
        over_request_rate_limit: "Zu viele Versuche. Bitte eine Minute warten.",
        user_banned: "Dieses Konto ist gesperrt.",
      };
      return setError(byCode[error.code ?? ""] ?? `Anmeldung fehlgeschlagen: ${error.message}`);
    }
    const next = params.get("next");
    router.push(next && next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard");
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <h1 className="text-xl font-semibold">Anmelden</h1>
      {params.get("confirmed") && <Notice tone="green">E-Mail bestätigt ✓ Bitte jetzt mit Ihrem Passwort anmelden.</Notice>}
      <Field label="E-Mail"><Input name="email" type="email" required autoComplete="email" /></Field>
      <Field label="Passwort"><Input name="password" type="password" required autoComplete="current-password" /></Field>
      {error && <Notice tone="red">{error}</Notice>}
      <Button className="w-full" disabled={busy}>{busy ? "Bitte warten …" : "Anmelden"}</Button>
      <div className="flex justify-between text-sm">
        <Link href="/forgot" className="text-zinc-500">Passwort vergessen?</Link>
        <Link href="/signup" className="text-emerald-700">Neu registrieren</Link>
      </div>
    </form>
  );
}
export default function LoginPage() {
  return <Suspense><LoginForm /></Suspense>;
}
