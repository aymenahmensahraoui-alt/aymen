import { getSession } from "@/lib/supabase/server";
import { Badge, Button, Card, Empty, PageHeader } from "@/components/ui";
import { formatEuro } from "@/lib/domain/order";
import { fmtDateTime } from "@/lib/utils";
import { setOrderStatus } from "../actions";
import { LiveRefresh } from "@/components/live-refresh";

const STATUS: Record<string, [string, "gray" | "amber" | "green" | "blue" | "red"]> = {
  new: ["Neu", "amber"], accepted: ["In Zubereitung", "blue"], ready: ["Fertig", "green"], completed: ["Abgeschlossen", "gray"], cancelled: ["Storniert", "red"],
};
const NEXT: Record<string, [string, string][]> = {
  new: [["accepted", "Annehmen"], ["cancelled", "Stornieren"]],
  accepted: [["ready", "Fertig"], ["cancelled", "Stornieren"]],
  ready: [["completed", "Abgeholt / geliefert"]],
};

export default async function Orders({ searchParams }: { searchParams: Promise<{ all?: string }> }) {
  const sp = await searchParams;
  const { sb, restaurant } = await getSession();
  let q = sb.from("orders").select("*").eq("restaurant_id", restaurant!.id).order("created_at", { ascending: false }).limit(100);
  if (!sp.all) q = q.in("status", ["new", "accepted", "ready"]);
  const { data: orders } = await q;
  return (
    <div>
      <LiveRefresh restaurantId={restaurant!.id} tables={["orders"]} sound />
      <PageHeader title="Bestellungen" desc="Neue Bestellungen erscheinen automatisch. Der Status wird Gästen am Telefon genannt.">
        <a href={sp.all ? "/dashboard/orders" : "/dashboard/orders?all=1"} className="text-sm text-emerald-700">{sp.all ? "Nur offene" : "Alle anzeigen"}</a>
      </PageHeader>
      {!orders?.length ? <Empty title="Keine offenen Bestellungen" desc="Sobald jemand anruft und bestellt, erscheint die Bestellung hier." /> : (
        <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
          {orders.map((o) => (
            <Card key={o.id}>
              <div className="flex items-start justify-between">
                <div><p className="text-lg font-semibold">{o.order_number}</p><p className="text-sm text-zinc-500">{fmtDateTime(o.created_at)} · {o.type === "pickup" ? "Abholung" : "Lieferung"}</p></div>
                <Badge tone={STATUS[o.status][1]}>{STATUS[o.status][0]}</Badge>
              </div>
              <ul className="my-3 space-y-1 text-sm">{(o.items as any[]).map((i, k) => (
                <li key={k} className="flex justify-between"><span>{i.qty}× {i.name}{Object.values(i.options ?? {}).length ? ` (${Object.values(i.options).join(", ")})` : ""}{i.note ? ` – ${i.note}` : ""}</span><span>{formatEuro(i.line_total_cents)}</span></li>
              ))}</ul>
              {o.delivery_fee_cents > 0 && <p className="flex justify-between text-sm text-zinc-500"><span>Liefergebühr</span><span>{formatEuro(o.delivery_fee_cents)}</span></p>}
              <p className="flex justify-between border-t border-zinc-100 pt-2 font-semibold"><span>Summe</span><span>{formatEuro(o.total_cents)}</span></p>
              <p className="mt-2 text-sm">{o.customer_name} · {o.customer_phone ?? "Nummer unterdrückt"}</p>
              {o.delivery_address && <p className="text-sm text-zinc-600">{o.delivery_address.street}, {o.delivery_address.zip} {o.delivery_address.city}</p>}
              {o.notes && <p className="mt-1 text-sm text-amber-700">Notiz: {o.notes}</p>}
              {o.pickup_eta && <p className="mt-1 text-xs text-zinc-500">Zugesagt: {fmtDateTime(o.pickup_eta)}</p>}
              <div className="mt-3 flex flex-wrap gap-2">{(NEXT[o.status] ?? []).map(([s, l]) => (
                <form key={s} action={setOrderStatus}><input type="hidden" name="id" value={o.id} /><input type="hidden" name="status" value={s} /><Button size="sm" variant={s === "cancelled" ? "outline" : "default"}>{l}</Button></form>
              ))}</div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
