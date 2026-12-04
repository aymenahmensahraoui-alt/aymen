import { saveHours } from "@/app/dashboard/actions";
import { DAYS, DAY_LABEL_DE, type OpeningHours } from "@/lib/domain/hours";
import { Field, Input, Textarea } from "@/components/ui";
import { Submit } from "@/components/submit";

export function HoursForm({ hours, closures, next }: { hours: OpeningHours; closures: { date: string; note?: string }[]; next?: string }) {
  return (
    <form action={saveHours} className="space-y-4">
      <input type="hidden" name="next" value={next ?? ""} />
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr className="text-left text-zinc-500"><th className="py-2">Tag</th><th>Geschlossen</th><th>1. Zeitraum</th><th>2. Zeitraum (optional)</th></tr></thead>
          <tbody>
            {DAYS.map((d) => {
              const ps = hours[d] ?? [];
              return (
                <tr key={d} className="border-t border-zinc-100">
                  <td className="py-2 pr-3 font-medium">{DAY_LABEL_DE[d]}</td>
                  <td><input type="checkbox" name={`${d}_closed`} defaultChecked={hours[d] !== undefined && ps.length === 0} className="h-4 w-4 accent-emerald-600" /></td>
                  {[0, 1].map((i) => (
                    <td key={i} className="py-1 pr-2">
                      <div className="flex items-center gap-1">
                        <Input type="time" name={`${d}_from${i + 1}`} defaultValue={ps[i]?.[0] ?? (i === 0 && hours[d] === undefined ? "11:30" : "")} className="w-28" />
                        <span>–</span>
                        <Input type="time" name={`${d}_to${i + 1}`} defaultValue={ps[i]?.[1] ?? (i === 0 && hours[d] === undefined ? "22:00" : "")} className="w-28" />
                      </div>
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-zinc-500">Über Mitternacht: z. B. 18:00 – 02:00 eintragen.</p>
      <Field label="Besondere Schließtage" hint="Ein Tag pro Zeile, z. B. „2026-12-24 Heiligabend“">
        <Textarea name="closures" defaultValue={closures.map((c) => `${c.date} ${c.note ?? ""}`.trim()).join("\n")} />
      </Field>
      <Submit>Speichern{next ? " und weiter" : ""}</Submit>
    </form>
  );
}
