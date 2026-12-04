import { notFound } from "next/navigation";
import Link from "next/link";
import { getSession } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { Badge, Card, PageHeader } from "@/components/ui";
import { fmtDateTime, fmtDuration } from "@/lib/utils";
import { OUTCOME } from "@/lib/outcome";

export default async function CallDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { sb, restaurant } = await getSession();
  const { data: c } = await sb.from("calls").select("*").eq("id", id).eq("restaurant_id", restaurant!.id).maybeSingle(); // RLS + explicit filter
  if (!c) notFound();
  const { data: t } = await sb.from("call_transcripts").select("messages").eq("call_id", id).maybeSingle();
  let recUrl: string | null = null;
  if (c.recording_path) {
    const { data } = await supabaseAdmin().storage.from("recordings").createSignedUrl(c.recording_path, 300); // 5 min
    recUrl = data?.signedUrl ?? null;
  }
  return (
    <div className="space-y-4">
      <Link href="/dashboard/calls" className="text-sm text-emerald-700">← Alle Anrufe</Link>
      <PageHeader title={`Anruf vom ${fmtDateTime(c.started_at ?? c.created_at)}`} desc={`${c.caller_phone ?? "Nummer unterdrückt"} · ${fmtDuration(c.duration_sec)}`}>
        {c.outcome && <Badge tone={OUTCOME[c.outcome][1]}>{OUTCOME[c.outcome][0]}</Badge>}
      </PageHeader>
      {c.summary && <Card><h2 className="mb-1 font-semibold">Zusammenfassung</h2><p className="text-sm">{c.summary}</p></Card>}
      {recUrl && <Card><h2 className="mb-2 font-semibold">Aufnahme</h2><audio controls src={recUrl} className="w-full" /></Card>}
      <Card>
        <h2 className="mb-3 font-semibold">Gesprächsverlauf</h2>
        {t?.messages?.length ? (
          <div className="space-y-2">{(t.messages as any[]).map((m, i) => (
            <div key={i} className={m.role === "caller" ? "mr-12 rounded-lg bg-zinc-100 p-2 text-sm" : "ml-12 rounded-lg bg-emerald-50 p-2 text-sm"}>
              <span className="mb-0.5 block text-xs text-zinc-500">{m.role === "caller" ? "Anrufer" : "Assistentin"}</span>{m.text}
            </div>
          ))}</div>
        ) : <p className="text-sm text-zinc-500">Kein Verlauf gespeichert (oder bereits nach Löschfrist entfernt).</p>}
      </Card>
    </div>
  );
}
