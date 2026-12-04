import { getSession } from "@/lib/supabase/server";
import { Badge, Card, Notice, PageHeader } from "@/components/ui";
import { PLANS, TRIAL_DAYS, TRIAL_MINUTES } from "@/lib/domain/plans";
import { fmtDateTime } from "@/lib/utils";
import { BillingButtons } from "./buttons";

const ST: Record<string, [string, "green" | "blue" | "amber" | "red" | "gray"]> = {
  trialing: ["Testphase", "blue"], active: ["Aktiv", "green"], past_due: ["Zahlung offen", "amber"], canceled: ["Gekündigt", "gray"], unpaid: ["Unbezahlt", "red"], incomplete: ["Nicht abgeschlossen", "gray"],
};

export default async function Billing({ searchParams }: { searchParams: Promise<{ success?: string; welcome?: string }> }) {
  const sp = await searchParams;
  const { sb, restaurant } = await getSession();
  const { data: s } = await sb.from("subscriptions").select("*").eq("restaurant_id", restaurant!.id).maybeSingle();
  const active = s && ["trialing", "active", "past_due"].includes(s.status);
  return (
    <div className="space-y-6">
      <PageHeader title="Tarif & Rechnungen" desc="Alle Preise netto zzgl. MwSt. Monatlich kündbar." />
      {sp.welcome && !active && <Notice tone="green">Super, die Einrichtung ist fertig! Wählen Sie einen Tarif – die ersten {TRIAL_DAYS} Tage sind kostenlos (bis {TRIAL_MINUTES} Minuten). Danach richten wir Ihre Telefonnummer ein.</Notice>}
      {sp.success && <Notice tone="green">Danke! Ihr Tarif ist aktiv (es kann ein paar Sekunden dauern, bis er hier erscheint).</Notice>}
      {active && s && (
        <Card className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-lg font-semibold">{s.plan ? PLANS[s.plan as keyof typeof PLANS].name : "Tarif"} <Badge tone={ST[s.status]?.[1] ?? "gray"}>{ST[s.status]?.[0] ?? s.status}</Badge></p>
            <p className="text-sm text-zinc-500">{s.status === "trialing" ? `Test endet am ${fmtDateTime(s.trial_ends_at)}` : `Nächste Abrechnung: ${fmtDateTime(s.current_period_end)}`}{s.cancel_at_period_end ? " · wird zum Periodenende gekündigt" : ""}</p>
            <p className="text-sm text-zinc-500">Verbraucht: {Number(s.used_minutes_period).toFixed(0)} von {s.status === "trialing" ? TRIAL_MINUTES : s.included_minutes} Minuten</p>
          </div>
          <BillingButtons mode="portal" />
        </Card>
      )}
      {!active && (
        <div className="grid gap-4 md:grid-cols-3">
          {Object.entries(PLANS).map(([id, p]) => (
            <Card key={id} className={id === "pro" ? "border-emerald-500 ring-1 ring-emerald-500" : ""}>
              <h3 className="text-lg font-semibold">{p.name}</h3>
              <p className="mt-1"><span className="text-3xl font-bold">{p.priceEur} €</span><span className="text-zinc-500"> / Monat</span></p>
              <p className="text-sm text-zinc-600">{p.includedMinutes} Minuten inkl., danach {(p.overageCentsPerMin / 100).toFixed(2).replace(".", ",")} €/Min.</p>
              <ul className="my-4 space-y-1 text-sm">{p.features.map((f) => <li key={f}>✓ {f}</li>)}</ul>
              <BillingButtons mode="checkout" plan={id} label={s?.trial_ends_at ? "Auswählen" : `${TRIAL_DAYS} Tage kostenlos testen`} />
            </Card>
          ))}
        </div>
      )}
      <p className="text-xs text-zinc-500">Zahlung sicher über Stripe. Für den Test ist eine Karte nötig; vor Ablauf kündbar, dann entstehen keine Kosten.</p>
    </div>
  );
}
