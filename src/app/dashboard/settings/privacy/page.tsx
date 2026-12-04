import { getSession } from "@/lib/supabase/server";
import { Card, CardTitle, Checkbox, Field, Input, Notice, PageHeader } from "@/components/ui";
import { Submit } from "@/components/submit";
import { SettingsTabs } from "@/components/settings-tabs";
import { deleteCallerData, savePrivacy } from "../../actions";

export default async function PrivacyPage({ searchParams }: { searchParams: Promise<{ deleted?: string; error?: string }> }) {
  const sp = await searchParams;
  const { sb, restaurant } = await getSession();
  const { data: s } = await sb.from("restaurant_settings").select("*").eq("restaurant_id", restaurant!.id).single();
  return (
    <div><PageHeader title="Einstellungen" /><SettingsTabs />
      <div className="grid gap-6 xl:grid-cols-2">
        <Card><CardTitle>Aufnahmen & Löschfristen</CardTitle>
          <form action={savePrivacy} className="space-y-4">
            <Checkbox name="recording_enabled" defaultChecked={s!.recording_enabled} label="Gespräche aufnehmen (Audio). Anrufer werden am Anfang informiert und können widersprechen." />
            <Notice tone="amber">Aufnahmen ohne Einwilligung können in Deutschland strafbar sein (§ 201 StGB). Standard ist deshalb „aus“ – der Gesprächsverlauf als Text reicht meist. Bitte vor dem Einschalten rechtlich prüfen lassen.</Notice>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Gesprächsverlauf (Tage)"><Input type="number" name="transcript_days" min={1} max={730} defaultValue={s!.transcript_retention_days} /></Field>
              <Field label="Aufnahmen (Tage)"><Input type="number" name="recording_days" min={1} max={365} defaultValue={s!.recording_retention_days} /></Field>
              <Field label="Bestellungen/Reservierungen (Tage)"><Input type="number" name="data_days" min={30} max={3650} defaultValue={s!.data_retention_days} /></Field>
            </div>
            <Submit>Speichern</Submit>
          </form>
        </Card>
        <Card><CardTitle>Daten eines Gastes löschen (Art. 17 DSGVO)</CardTitle>
          <p className="mb-3 text-sm text-zinc-600">Ein Gast verlangt die Löschung? Telefonnummer eingeben – alle Anrufe, Bestellungen und Reservierungen dieser Nummer werden endgültig gelöscht.</p>
          {sp.deleted && <div className="mb-3"><Notice tone="green">{sp.deleted} Einträge gelöscht.</Notice></div>}
          {sp.error && <div className="mb-3"><Notice tone="red">{sp.error}</Notice></div>}
          <form action={deleteCallerData} className="flex gap-2"><Input name="phone" required placeholder="0151 2345678" /><Submit variant="destructive">Löschen</Submit></form>
        </Card>
      </div>
    </div>
  );
}
