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
    const { error } = await supabaseBrowser().auth.signInWithPassword({ email: String(f.get("email")).trim(), password: String(f.get("password")) });
    setBusy(false);
    if (error) return setError("E-Mail oder Passwort ist falsch, oder die E-Mail ist noch nicht bestätigt.");
    const next = params.get("next");
    router.push(next && next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard");
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <h1 className="text-xl font-semibold">Anmelden</h1>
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
