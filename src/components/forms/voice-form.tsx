import { saveVoice } from "@/app/dashboard/actions";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui";
import { Submit } from "@/components/submit";

const LANGS = [["de", "Deutsch"], ["en", "Englisch"], ["fr", "Französisch"], ["ar", "Arabisch"], ["tr", "Türkisch"]] as const;

export function VoiceForm({ s, voices, next }: { s: Record<string, any>; voices: Record<string, any>[]; next?: string }) {
  return (
    <form action={saveVoice} className="space-y-5">
      <input type="hidden" name="next" value={next ?? ""} />
      <div>
        <p className="mb-2 text-sm font-medium text-zinc-700">Stimme</p>
        <div className="grid gap-3 sm:grid-cols-3">
          {voices.map((v) => {
            const sample = v.sample_urls?.[s.primary_language] ?? v.sample_urls?.de;
            return (
              <label key={v.id} className="cursor-pointer rounded-xl border border-zinc-200 p-3 has-[:checked]:border-emerald-500 has-[:checked]:ring-1 has-[:checked]:ring-emerald-500">
                <div className="flex items-center justify-between">
                  <span className="font-medium">{v.display_name}</span>
                  <input type="radio" name="voice_id" value={v.id} defaultChecked={s.voice_id === v.id} className="accent-emerald-600" />
                </div>
                <p className="text-xs text-zinc-500">{v.gender === "female" ? "Frauenstimme" : "Männerstimme"} · spricht alle 5 Sprachen</p>
                {sample ? <audio controls preload="none" src={sample} className="mt-2 h-8 w-full" /> : <p className="mt-2 text-xs text-zinc-400">Hörprobe: im Testanruf</p>}
              </label>
            );
          })}
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name der Assistentin"><Input name="agent_name" defaultValue={s.agent_name} maxLength={30} /></Field>
        <Field label="Begrüßt Anrufer auf"><Select name="primary_language" defaultValue={s.primary_language}>{LANGS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select></Field>
      </div>
      <div>
        <p className="mb-2 text-sm font-medium text-zinc-700">Sprachen, in die gewechselt werden darf</p>
        <div className="flex flex-wrap gap-4">{LANGS.map(([v, l]) => <Checkbox key={v} name="languages" value={v} defaultChecked={s.enabled_languages?.includes(v)} label={l} />)}</div>
      </div>
      <Field label="Eigene Begrüßung (optional)" hint="Der Hinweis „Ich bin eine KI-Assistentin“ wird immer automatisch angehängt (EU AI Act).">
        <Textarea name="greeting" defaultValue={s.greeting_template ?? ""} placeholder="Pizzeria Roma, guten Tag!" />
      </Field>
      <Submit>Speichern{next ? " und weiter" : ""}</Submit>
    </form>
  );
}
