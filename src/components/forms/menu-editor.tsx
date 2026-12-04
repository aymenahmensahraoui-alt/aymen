import { deleteMenuItem, saveMenuItem, toggleMenuItem } from "@/app/dashboard/actions";
import { formatEuro } from "@/lib/domain/order";
import { formatOptions } from "@/lib/domain/menu-options";
import { Badge, Button, Card, CardTitle, Checkbox, Empty, Field, Input } from "@/components/ui";
import { Submit } from "@/components/submit";

const TAGS = [["halal", "Halal"], ["vegetarian", "Vegetarisch"], ["vegan", "Vegan"], ["spicy", "Scharf"]] as const;

export function MenuEditor({ items, back }: { items: Record<string, any>[]; back: string }) {
  const groups = items.reduce<Record<string, Record<string, any>[]>>((acc, i) => ((acc[i.category] ??= []).push(i), acc), {});
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
      <div className="space-y-4">
        {!items.length && <Empty title="Noch keine Gerichte" desc="Ohne Speisekarte kann die Assistentin keine Bestellungen annehmen – Reservierungen und Fragen funktionieren trotzdem." />}
        {Object.entries(groups).map(([cat, list]) => (
          <Card key={cat}>
            <CardTitle>{cat}</CardTitle>
            <ul className="divide-y divide-zinc-100">
              {list.map((m) => (
                <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <div>
                    <p className={m.is_available ? "font-medium" : "font-medium text-zinc-400 line-through"}>{m.name} <span className="font-normal text-zinc-500">· {formatEuro(m.price_cents)}</span></p>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {m.tags.map((t: string) => <Badge key={t} tone="green">{t}</Badge>)}
                      {m.allergens.length > 0 && <Badge>Allergene: {m.allergens.join(", ")}</Badge>}
                      {m.options.length > 0 && <Badge tone="blue">{formatOptions(m.options)}</Badge>}
                    </div>
                  </div>
                  <div className="flex gap-1">
                    <form action={toggleMenuItem}><input type="hidden" name="id" value={m.id} /><input type="hidden" name="available" value={m.is_available ? "0" : "1"} /><Button size="sm" variant="outline">{m.is_available ? "Heute aus" : "Wieder da"}</Button></form>
                    <form action={deleteMenuItem}><input type="hidden" name="id" value={m.id} /><Button size="sm" variant="ghost" aria-label="Löschen">✕</Button></form>
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </div>
      <Card className="h-fit">
        <CardTitle>Gericht hinzufügen</CardTitle>
        <form action={saveMenuItem} className="space-y-3">
          <input type="hidden" name="back" value={back} />
          <Field label="Name"><Input name="name" required placeholder="Pizza Margherita" /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Kategorie"><Input name="category" placeholder="Pizza" list="cats" /></Field>
            <Field label="Preis (€)"><Input name="price" required inputMode="decimal" placeholder="9,50" /></Field>
          </div>
          <datalist id="cats">{Object.keys(groups).map((c) => <option key={c} value={c} />)}</datalist>
          <Field label="Beschreibung (optional)"><Input name="description" /></Field>
          <Field label="Optionen (optional)" hint="z. B. „Größe: klein, groß +2,00; Extra: Käse +1,00“"><Input name="options" /></Field>
          <Field label="Allergene (Buchstaben A–N)" hint="z. B. „A, G“ – die Assistentin nennt nur, was hier steht."><Input name="allergens" /></Field>
          <div className="flex flex-wrap gap-3">{TAGS.map(([v, l]) => <Checkbox key={v} name="tags" value={v} label={l} />)}</div>
          <Submit>Hinzufügen</Submit>
        </form>
      </Card>
    </div>
  );
}
