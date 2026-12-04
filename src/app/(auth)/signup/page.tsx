"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/client";
import { Button, Checkbox, Field, Input, Notice } from "@/components/ui";
import { TRIAL_DAYS } from "@/lib/domain/plans";

export default function SignupPage() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const password = String(f.get("password"));
    if (password.length < 10) return setError("Das Passwort braucht mindestens 10 Zeichen.");
    if (!f.get("consent")) return setError("Bitte AGB, Datenschutz und AVV akzeptieren.");
    setBusy(true);
    setError(null);
    const { data, error } = await supabaseBrowser().auth.signUp({
      email: String(f.get("email")).trim(),
      password,
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback?next=/onboarding`,
        data: {
          full_name: String(f.get("full_name")).trim(),
          restaurant_name: String(f.get("restaurant_name")).trim(),
          terms_accepted_at: new Date().toISOString(),
          terms_version: "2026-12-draft",
        },
      },
    });
    setBusy(false);
    // Generic message on "already registered" so we don't reveal which emails exist
    if (error?.code === "over_email_send_rate_limit")
      return setError("Gerade wurden zu viele E-Mails verschickt. Bitte in ca. 1 Stunde erneut versuchen.");
    if (error && !/registered|exists/i.test(error.message)) return setError(error.message);
    if (data?.session) return router.push("/onboarding");
    setSent(true);
  }

  if (sent)
    return (
      <div className="space-y-3 text-center">
        <h1 className="text-xl font-semibold">Fast geschafft!</h1>
        <p className="text-sm text-zinc-600">Wenn die Adresse noch nicht registriert ist, haben wir Ihnen einen Bestätigungslink geschickt. Bitte öffnen Sie Ihr Postfach.</p>
        <Link href="/login" className="text-sm text-emerald-700">Zur Anmeldung</Link>
      </div>
    );

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">Restaurant registrieren</h1>
        <p className="text-sm text-zinc-500">{TRIAL_DAYS} Tage kostenlos testen. Dauert ca. 5 Minuten.</p>
      </div>
      <Field label="Ihr Name"><Input name="full_name" required autoComplete="name" /></Field>
      <Field label="Name des Restaurants"><Input name="restaurant_name" required placeholder="z. B. Pizzeria Roma" /></Field>
      <Field label="E-Mail"><Input name="email" type="email" required autoComplete="email" /></Field>
      <Field label="Passwort" hint="Mindestens 10 Zeichen"><Input name="password" type="password" required minLength={10} autoComplete="new-password" /></Field>
      <Checkbox name="consent" required label={<>Ich akzeptiere die <Link className="underline" href="/legal/agb" target="_blank">AGB</Link>, die <Link className="underline" href="/legal/datenschutz" target="_blank">Datenschutzerklärung</Link> und den <Link className="underline" href="/legal/avv" target="_blank">Auftragsverarbeitungsvertrag (AVV)</Link>.</>} />
      {error && <Notice tone="red">{error}</Notice>}
      <Button className="w-full" disabled={busy}>{busy ? "Bitte warten …" : "Konto erstellen"}</Button>
      <p className="text-center text-sm text-zinc-500">Schon registriert? <Link href="/login" className="text-emerald-700">Anmelden</Link></p>
    </form>
  );
}
