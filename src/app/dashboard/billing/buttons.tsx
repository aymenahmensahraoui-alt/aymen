"use client";
import { useState } from "react";
import { Button, Notice } from "@/components/ui";

export function BillingButtons({ mode, plan, label }: { mode: "checkout" | "portal"; plan?: string; label?: string }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function go() {
    setBusy(true);
    setErr(null);
    const r = await fetch(`/api/billing/${mode}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ plan }) });
    const j = await r.json().catch(() => ({}));
    if (j.url) return (window.location.href = j.url);
    setErr(j.error?.message ?? "Zahlungsanbieter nicht erreichbar. Ist Stripe konfiguriert?");
    setBusy(false);
  }
  return (
    <div className="space-y-2">
      <Button className="w-full" onClick={go} disabled={busy} variant={mode === "portal" ? "outline" : "default"}>{busy ? "Weiterleitung …" : mode === "portal" ? "Tarif, Karte & Rechnungen verwalten" : label}</Button>
      {err && <Notice tone="red">{err}</Notice>}
    </div>
  );
}
