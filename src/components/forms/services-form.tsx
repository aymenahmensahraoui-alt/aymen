import { saveServices } from "@/app/dashboard/actions";
import { Checkbox, Field, Input } from "@/components/ui";
import { Submit } from "@/components/submit";

export function ServicesForm({ s }: { s: Record<string, any> }) {
  const eur = (c: number) => (c / 100).toFixed(2).replace(".", ",");
  return (
    <form action={saveServices} className="grid gap-4 sm:grid-cols-2">
      <div className="space-y-2 sm:col-span-2">
        <Checkbox name="orders_enabled" defaultChecked={s.orders_enabled} label="Bestellungen am Telefon annehmen" />
        <Checkbox name="pickup_enabled" defaultChecked={s.pickup_enabled} label="Abholung" />
        <Checkbox name="delivery_enabled" defaultChecked={s.delivery_enabled} label="Lieferung" />
        <Checkbox name="reservations_enabled" defaultChecked={s.reservations_enabled} label="Tischreservierungen annehmen" />
      </div>
      <Field label="Abholbereit nach (Minuten)"><Input name="pickup_lead_minutes" type="number" min={0} max={240} defaultValue={s.pickup_lead_minutes} /></Field>
      <Field label="Liefergebiet (PLZ)" hint="Leer = keine Einschränkung"><Input name="delivery_zips" defaultValue={(s.delivery_zips ?? []).join(", ")} placeholder="10115, 10117" /></Field>
      <Field label="Mindestbestellwert Lieferung (€)"><Input name="delivery_min" defaultValue={eur(s.delivery_min_order_cents)} /></Field>
      <Field label="Liefergebühr (€)"><Input name="delivery_fee" defaultValue={eur(s.delivery_fee_cents)} /></Field>
      <Field label="Plätze gleichzeitig reservierbar" hint="Wie viele Gäste dürfen per Telefon gleichzeitig reserviert sein?"><Input name="capacity" type="number" min={0} defaultValue={s.reservation_capacity_per_slot} /></Field>
      <Field label="Dauer einer Reservierung (Minuten)"><Input name="duration" type="number" min={15} max={600} defaultValue={s.reservation_duration_min} /></Field>
      <div className="sm:col-span-2"><Submit>Speichern</Submit></div>
    </form>
  );
}
