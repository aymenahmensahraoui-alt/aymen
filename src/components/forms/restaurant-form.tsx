import { saveRestaurant } from "@/app/dashboard/actions";
import { Field, Input } from "@/components/ui";
import { Submit } from "@/components/submit";

export function RestaurantForm({ r, defaultName, next, back }: { r?: Record<string, any> | null; defaultName?: string; next?: string; back?: string }) {
  return (
    <form action={saveRestaurant} className="grid gap-4 sm:grid-cols-2">
      <input type="hidden" name="next" value={next ?? ""} />
      <input type="hidden" name="back" value={back ?? ""} />
      <div className="sm:col-span-2"><Field label="Name des Restaurants"><Input name="name" required defaultValue={r?.name ?? defaultName} /></Field></div>
      <div className="sm:col-span-2"><Field label="Straße und Hausnummer"><Input name="address_street" defaultValue={r?.address_street ?? ""} /></Field></div>
      <Field label="PLZ"><Input name="address_zip" inputMode="numeric" defaultValue={r?.address_zip ?? ""} /></Field>
      <Field label="Ort"><Input name="address_city" defaultValue={r?.address_city ?? ""} /></Field>
      <Field label="Telefon für Weiterleitung an einen Menschen" hint="Wird angerufen, wenn ein Gast mit einer Person sprechen möchte."><Input name="human_phone" type="tel" defaultValue={r?.human_phone ?? ""} placeholder="030 1234567" /></Field>
      <Field label="WhatsApp-Nummer für neue Bestellungen"><Input name="whatsapp_notify_phone" type="tel" defaultValue={r?.whatsapp_notify_phone ?? ""} placeholder="0151 2345678" /></Field>
      <div className="sm:col-span-2"><Field label="Kontakt-E-Mail"><Input name="contact_email" type="email" defaultValue={r?.contact_email ?? ""} /></Field></div>
      <div className="sm:col-span-2"><Submit>Speichern{next ? " und weiter" : ""}</Submit></div>
    </form>
  );
}
