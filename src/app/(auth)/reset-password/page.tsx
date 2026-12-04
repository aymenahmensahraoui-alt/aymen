"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/client";
import { Button, Field, Input, Notice } from "@/components/ui";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const password = String(new FormData(e.currentTarget).get("password"));
    if (password.length < 10) return setError("Mindestens 10 Zeichen.");
    const { error } = await supabaseBrowser().auth.updateUser({ password });
    if (error) return setError(error.message);
    router.push("/dashboard");
  }
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <h1 className="text-xl font-semibold">Neues Passwort</h1>
      <Field label="Neues Passwort"><Input name="password" type="password" minLength={10} required /></Field>
      {error && <Notice tone="red">{error}</Notice>}
      <Button className="w-full">Speichern</Button>
    </form>
  );
}
