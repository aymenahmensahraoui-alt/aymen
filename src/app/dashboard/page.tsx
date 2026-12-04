import Link from "next/link";
import { getSession } from "@/lib/supabase/server";
import { Card, PageHeader, Badge, buttonVariants } from "@/components/ui";
import { formatEuro } from "@/lib/domain/order";
import { fmtDateTime } from "@/lib/utils";
import { maskPhone } from "@/lib/domain/phone";
import { LiveRefresh } from "@/components/live-refresh";
import { TRIAL_MINUTES } from "@/lib/domain/plans";

const LANG = { de: "Deutsch", en: "Englisch", fr: "Französisch", ar: "Arabisch", tr: "Türkisch" } as Record<string, string>;

export default async function Overview() {
  const { sb, restaurant } = await getSession();
  const rid = restaurant!.id;
  const since = new Date(Date.now() - 7 * 86400000).toISOString();
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const [calls, orders, resv, sub, latest] = await Promise.all([
    sb.from("calls").select("outcome,duration_sec,detected_languages,started_at,is_test").eq("restaurant_id", rid).gte("created_at", since),
    sb.from("orders").select("total_cents,created_at,status").eq("restaurant_id", rid).gte("created_at", since),
    sb.from("reservations").select("party_size,starts_at,status").eq("restaurant_id", rid).gte("created_at", since),
    sb.from("subscriptions").select("*").eq("restaurant_id", rid).maybeSingle(),
    sb.from("orders").select("id,order_number,customer_name,total_cents,status,created_at,customer_phone").eq("restaurant_id", rid).order("created_at", { ascending: false }).limit(5),
  ]);
  const real = (calls.data ?? []).filter((c) => !c.is_test);
  const orderSum = (orders.data ?? []).filter((o) => o.status !== "cancelled").reduce((s, o) => s + o.total_cents, 0);
  const langs = new Map<string, number>();
  real.forEach((c) => (c.detected_languages ?? []).forEach((l: string) => langs.set(l, (langs.get(l) ?? 0) + 1)));
  const s = sub.data;
  const included = s?.status === "trialing" ? TRIAL_MINUTES : s?.included_minutes ?? 0;
  const used = Number(s?.used_minutes_period ?? 0);

  const kpis = [
    ["Anrufe (7 Tage)", String(real.length)],
    ["Bestellungen (7 Tage)", String(orders.data?.length ?? 0)],
    ["Umsatz über Telefon", formatEuro(orderSum)],
    ["Reservierungen (7 Tage)", String(resv.data?.length ?? 0)],
  ];
  return (
    <div className="space-y-6">
      <LiveRefresh restaurantId={rid} tables={["orders", "calls", "reservations"]} sound />
      <PageHeader title="Übersicht" desc="Was Ihre Assistentin in den letzten 7 Tagen erledigt hat." />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map(([l, v]) => <Card key={l}><p className="text-sm text-zinc-500">{l}</p><p className="mt-1 text-2xl font-semibold">{v}</p></Card>)}
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <div className="mb-3 flex items-center justify-between"><h2 className="font-semibold">Neueste Bestellungen</h2><Link className="text-sm text-emerald-700" href="/dashboard/orders">Alle</Link></div>
          {latest.data?.length ? (
            <ul className="divide-y divide-zinc-100 text-sm">{latest.data.map((o) => (
              <li key={o.id} className="flex justify-between py-2"><span><b>{o.order_number}</b> · {o.customer_name} · {maskPhone(o.customer_phone)}</span><span>{formatEuro(o.total_cents)} · {fmtDateTime(o.created_at)}</span></li>
            ))}</ul>
          ) : <p className="text-sm text-zinc-500">Noch keine Bestellungen. <Link className="text-emerald-700" href="/onboarding?step=5">Testanruf machen</Link></p>}
        </Card>
        <Card>
          <h2 className="mb-3 font-semibold">Minuten in diesem Zeitraum</h2>
          <p className="text-2xl font-semibold">{used.toFixed(0)} <span className="text-base font-normal text-zinc-500">/ {included}</span></p>
          <div className="mt-2 h-2 rounded bg-zinc-100"><div className="h-2 rounded bg-emerald-500" style={{ width: `${Math.min(100, included ? (used / included) * 100 : 0)}%` }} /></div>
          <h3 className="mb-2 mt-5 text-sm font-semibold">Sprachen der Anrufer</h3>
          <div className="flex flex-wrap gap-1">{langs.size ? [...langs].map(([l, n]) => <Badge key={l} tone="blue">{LANG[l] ?? l}: {n}</Badge>) : <span className="text-sm text-zinc-500">–</span>}</div>
          <Link href="/dashboard/billing" className={buttonVariants({ variant: "outline", size: "sm", className: "mt-5" })}>Tarif</Link>
        </Card>
      </div>
    </div>
  );
}
