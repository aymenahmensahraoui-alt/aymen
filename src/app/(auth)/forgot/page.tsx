"use client";
import { useState } from "react";
import Link from "next/link";
import { supabaseBrowser } from "@/lib/supabase/client";
import { Button, Field, Input, Notice } from "@/components/ui";

export default function ForgotPage() {
  const [done, setDone] = useState(false);
  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const email = String(new FormData(e.currentTarget).get("email")).trim();
    await supabaseBrowser().auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/auth/callback?next=/reset-password` });
    setDone(true); // same answer whether the address exists or not
  }
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <h1 className="text-xl font-semibold">Passwort zurücksetzen</h1>
      {done ? <Notice tone="green">Falls ein Konto existiert, ist ein Link unterwegs.</Notice> : (
        <>
          <Field label="E-Mail"><Input name="email" type="email" required /></Field>
          <Button className="w-full">Link senden</Button>
        </>
      )}
      <Link href="/login" className="block text-center text-sm text-emerald-700">Zurück zur Anmeldung</Link>
    </form>
  );
}
