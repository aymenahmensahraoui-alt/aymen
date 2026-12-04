import { redirect } from "next/navigation";
import Link from "next/link";
import { getSession } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { Badge, Button, Card, CardTitle, Input, PageHeader } from "@/components/ui";
import { Logo } from "@/components/logo";
import { PLANS } from "@/lib/domain/plans";
import { provisionNumber, setSuspended } from "./actions";

export const dynamic = "force-dynamic";

export default async function Admin() {
  const { user, profile } = await getSession();
  if (!user || profile?.role !== "admin") redirect("/dashboard");
  const db = supabaseAdmin();
  const since = new Date(Date.now() - 30 * 86400000).toISOString();
  const [{ data: rs }, { data: subs }, { data: calls }, { data: reqs }, { data: failed }] = await Promise.all([
    db.from("restaurants").select("id,name,status,created_at,address_city,onboarding_step").order("created_at", { ascending: false }),
    db.from("subscriptions").select("*"),
    db.from("calls").select("restaurant_id,duration_sec,cost_cents,is_test").gte("created_at", since),
    db.from("phone_numbers").select("*, restaurants(name)").eq("status", "pending_regulatory"),
    db.from("outbox_events").select("id,type,last_error,restaurant_id").eq("status", "failed").limit(20),
  ]);
  const by = (rid: string) => {
    const cs = (calls ?? []).filter((c) => c.restaurant_id === rid);
    return { n: cs.length, min: Math.round(cs.reduce((s, c) => s + (c.duration_sec ?? 0), 0) / 60), cost: cs.reduce((s, c) => s + (c.cost_cents ?? 0), 0) / 100 };
  };
  const subOf = (rid: string) => subs?.find((s) => s.restaurant_id === rid);
  const mrr = (subs ?? []).filter((s) => s.status === "active" && s.plan).reduce((t, s) => t + PLANS[s.plan as keyof typeof PLANS].priceEur, 0);
  const cost30 = (calls ?? []).reduce((s, c) => s + (c.cost_cents ?? 0), 0) / 100;
  return (
    <div className="mx-auto max-w-7xl space-y-6 p-6">
      <div className="flex justify-between"><Logo href="/admin" /><Link href="/dashboard" className="text-sm text-zinc-500">Zum eigenen Dashboard</Link></div>
      <PageHeader title="Admin" desc="Alle Restaurants, Kosten und offene Aufgaben" />
      <div className="grid gap-4 sm:grid-cols-4">
        {[["Restaurants", rs?.length ?? 0], ["Zahlende", (subs ?? []).filter((s) => s.status === "active").length], ["MRR (netto)", `${mrr} €`], ["Voice-Kosten 30 T. (USD)", cost30.toFixed(2)]].map(([l, v]) => <Card key={String(l)}><p className="text-sm text-zinc-500">{l}</p><p className="text-2xl font-semibold">{v}</p></Card>)}
      </div>
      <Card>
        <CardTitle>Nummern-Anträge ({reqs?.length ?? 0})</CardTitle>
        <p className="mb-3 text-xs text-zinc-500">1) In Twilio Console Regulatory Bundle + Address für das Restaurant anlegen. 2) SIDs hier eintragen → kauft die Nummer, verbindet sie mit Vapi und dem Assistenten.</p>
        {reqs?.map((r) => (
          <form key={r.id} action={provisionNumber} className="mb-3 grid gap-2 rounded-lg border border-zinc-200 p-3 text-sm md:grid-cols-[1.5fr_1fr_1fr_1fr_auto]">
            <input type="hidden" name="id" value={r.id} />
            <div><b>{(r as any).restaurants?.name}</b><br />{r.request?.mode} · Vorwahl 0{r.request?.area_code} · {r.request?.address?.street}, {r.request?.address?.zip} {r.request?.address?.city}
              {r.request?.last_error && <p className="text-red-600">Fehler: {r.request.last_error}</p>}</div>
            <Input name="e164" placeholder="+4930… (leer = erste freie)" />
            <Input name="bundle_sid" required placeholder="BU…" />
            <Input name="address_sid" required placeholder="AD…" />
            <Button size="sm">Kaufen & verbinden</Button>
          </form>
        ))}
      </Card>
      <Card className="overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead className="bg-zinc-50 text-left text-zinc-500"><tr><th className="p-3">Restaurant</th><th>Status</th><th>Tarif</th><th>Anrufe 30 T.</th><th>Minuten</th><th>Kosten $</th><th>Umsatz €</th><th></th></tr></thead>
          <tbody>{rs?.map((r) => { const u = by(r.id); const s = subOf(r.id); return (
            <tr key={r.id} className="border-t border-zinc-100">
              <td className="p-3">{r.name}<br /><span className="text-xs text-zinc-500">{r.address_city} · Schritt {r.onboarding_step}/5</span></td>
              <td><Badge tone={r.status === "active" ? "green" : r.status === "suspended" ? "red" : "gray"}>{r.status}</Badge></td>
              <td>{s?.plan ?? "–"} {s && <Badge>{s.status}</Badge>}</td>
              <td>{u.n}</td><td>{u.min}</td><td>{u.cost.toFixed(2)}</td>
              <td>{s?.status === "active" && s.plan ? PLANS[s.plan as keyof typeof PLANS].priceEur : 0}</td>
              <td className="pr-3"><form action={setSuspended}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="suspend" value={r.status === "suspended" ? "0" : "1"} /><Button size="sm" variant="outline">{r.status === "suspended" ? "Aktivieren" : "Sperren"}</Button></form></td>
            </tr>); })}</tbody>
        </table>
      </Card>
      {failed?.length ? <Card><CardTitle>Fehlgeschlagene GHL-Nachrichten</CardTitle><ul className="text-sm">{failed.map((f) => <li key={f.id}>{f.type}: {f.last_error}</li>)}</ul></Card> : null}
    </div>
  );
}
