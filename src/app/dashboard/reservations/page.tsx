import { getSession } from "@/lib/supabase/server";
import { Badge, Button, Card, Empty, PageHeader } from "@/components/ui";
import { setReservationStatus } from "../actions";
import { LiveRefresh } from "@/components/live-refresh";

const ST: Record<string, [string, "green" | "gray" | "red" | "blue"]> = { confirmed: ["Bestätigt", "green"], seated: ["Platziert", "blue"], cancelled: ["Storniert", "gray"], no_show: ["Nicht erschienen", "red"] };

export default async function Reservations() {
  const { sb, restaurant } = await getSession();
  const tz = restaurant!.timezone;
  const from = new Date(Date.now() - 12 * 3600000).toISOString();
  const { data } = await sb.from("reservations").select("*").eq("restaurant_id", restaurant!.id).gte("starts_at", from).order("starts_at").limit(200);
  const day = (iso: string) => new Intl.DateTimeFormat("de-DE", { timeZone: tz, weekday: "long", day: "2-digit", month: "long" }).format(new Date(iso));
  const time = (iso: string) => new Intl.DateTimeFormat("de-DE", { timeZone: tz, timeStyle: "short" }).format(new Date(iso));
  const groups = (data ?? []).reduce<Record<string, any[]>>((a, r) => ((a[day(r.starts_at)] ??= []).push(r), a), {});
  return (
    <div>
      <LiveRefresh restaurantId={restaurant!.id} tables={["reservations"]} />
      <PageHeader title="Reservierungen" desc="Kommende Reservierungen, nach Tag sortiert." />
      {!data?.length ? <Empty title="Keine kommenden Reservierungen" /> : (
        <div className="space-y-4">{Object.entries(groups).map(([d, list]) => (
          <Card key={d}>
            <h2 className="mb-2 font-semibold">{d} <span className="font-normal text-zinc-500">· {list.filter((r) => r.status === "confirmed").reduce((s, r) => s + r.party_size, 0)} Gäste</span></h2>
            <ul className="divide-y divide-zinc-100">{list.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <span><b>{time(r.starts_at)}</b> · {r.party_size} Pers. · {r.customer_name} · {r.customer_phone ?? "–"}{r.notes ? ` · ${r.notes}` : ""}</span>
                <span className="flex items-center gap-2"><Badge tone={ST[r.status][1]}>{ST[r.status][0]}</Badge>
                  {r.status === "confirmed" && ([["seated", "Platziert"], ["no_show", "No-Show"], ["cancelled", "Storno"]] as const).map(([s, l]) => (
                    <form key={s} action={setReservationStatus}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="status" value={s} /><Button size="sm" variant="outline">{l}</Button></form>
                  ))}</span>
              </li>
            ))}</ul>
          </Card>
        ))}</div>
      )}
    </div>
  );
}
