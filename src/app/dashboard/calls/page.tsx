import Link from "next/link";
import { getSession } from "@/lib/supabase/server";
import { Badge, Card, Empty, PageHeader } from "@/components/ui";
import { fmtDateTime, fmtDuration } from "@/lib/utils";
import { maskPhone } from "@/lib/domain/phone";
import { OUTCOME } from "@/lib/outcome";


export default async function Calls() {
  const { sb, restaurant } = await getSession();
  const { data } = await sb.from("calls").select("*").eq("restaurant_id", restaurant!.id).order("created_at", { ascending: false }).limit(100);
  return (
    <div>
      <PageHeader title="Anrufe" desc="Alle Gespräche der Assistentin. Nummern sind in der Liste gekürzt." />
      {!data?.length ? <Empty title="Noch keine Anrufe" /> : (
        <>
        <ul className="space-y-2 md:hidden">{data.map((c) => (
          <li key={c.id}><Link href={`/dashboard/calls/${c.id}`} className="flex items-center justify-between rounded-xl border border-zinc-200 bg-white p-3 active:bg-zinc-50">
            <div>
              <p className="text-sm font-medium">{maskPhone(c.caller_phone)} {c.is_test && <Badge>Test</Badge>}</p>
              <p className="text-xs text-zinc-500">{fmtDateTime(c.started_at ?? c.created_at)} · {fmtDuration(c.duration_sec)} · {(c.detected_languages ?? []).join(", ").toUpperCase() || "–"}</p>
            </div>
            {c.outcome ? <Badge tone={OUTCOME[c.outcome][1]}>{OUTCOME[c.outcome][0]}</Badge> : <Badge tone="amber">Läuft</Badge>}
          </Link></li>
        ))}</ul>
        <Card className="hidden overflow-x-auto p-0 md:block">
          <table className="w-full text-sm">
            <thead className="bg-zinc-50 text-left text-zinc-500"><tr><th className="p-3">Zeit</th><th>Anrufer</th><th>Dauer</th><th>Sprache</th><th>Ergebnis</th><th></th></tr></thead>
            <tbody>{data.map((c) => (
              <tr key={c.id} className="border-t border-zinc-100">
                <td className="p-3">{fmtDateTime(c.started_at ?? c.created_at)} {c.is_test && <Badge>Test</Badge>}</td>
                <td>{maskPhone(c.caller_phone)}</td><td>{fmtDuration(c.duration_sec)}</td>
                <td>{(c.detected_languages ?? []).join(", ").toUpperCase() || "–"}</td>
                <td>{c.outcome ? <Badge tone={OUTCOME[c.outcome][1]}>{OUTCOME[c.outcome][0]}</Badge> : c.status === "ended" ? "–" : <Badge tone="amber">Läuft</Badge>}</td>
                <td className="pr-3 text-right"><Link className="text-emerald-700" href={`/dashboard/calls/${c.id}`}>Details</Link></td>
              </tr>
            ))}</tbody>
          </table>
        </Card>
        </>
      )}
    </div>
  );
}
