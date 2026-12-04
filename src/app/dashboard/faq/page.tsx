import { getSession } from "@/lib/supabase/server";
import { Badge, Button, Card, CardTitle, Checkbox, Empty, Field, Input, PageHeader, Textarea } from "@/components/ui";
import { Submit } from "@/components/submit";
import { deleteFaq, saveFaq } from "../actions";

const IDEAS = ["Gibt es Parkplätze?", "Kann man mit Karte zahlen?", "Gibt es WLAN?", "Wie lautet der Toilettencode?", "Ist das Fleisch halal?", "Sind Hunde erlaubt?"];

export default async function FaqPage() {
  const { sb, restaurant } = await getSession();
  const { data } = await sb.from("faqs").select("*").eq("restaurant_id", restaurant!.id).order("created_at");
  return (
    <div>
      <PageHeader title="Häufige Fragen" desc="Antworten, die die Assistentin am Telefon geben darf." />
      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <div className="space-y-3">
          {!data?.length && <Empty title="Noch keine Fragen" desc={`Ideen: ${IDEAS.join(" · ")}`} />}
          {data?.map((f) => (
            <Card key={f.id} className="flex items-start justify-between gap-3">
              <div><p className="font-medium">{f.question} {f.is_sensitive && <Badge tone="amber">vertraulich</Badge>}</p><p className="text-sm text-zinc-600">{f.answer}</p></div>
              <form action={deleteFaq}><input type="hidden" name="id" value={f.id} /><Button size="sm" variant="ghost" aria-label="Löschen">✕</Button></form>
            </Card>
          ))}
        </div>
        <Card className="h-fit"><CardTitle>Frage hinzufügen</CardTitle>
          <form action={saveFaq} className="space-y-3">
            <Field label="Frage"><Input name="question" required list="ideas" /></Field>
            <datalist id="ideas">{IDEAS.map((i) => <option key={i} value={i} />)}</datalist>
            <Field label="Antwort"><Textarea name="answer" required /></Field>
            <Checkbox name="is_sensitive" label="Vertraulich (z. B. Toilettencode) – wird am Telefon genannt, aber in Listen ausgeblendet" />
            <Submit>Hinzufügen</Submit>
          </form>
        </Card>
      </div>
    </div>
  );
}
