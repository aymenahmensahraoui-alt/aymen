import { getSession } from "@/lib/supabase/server";
import { Badge, Card, CardTitle, Field, Input, Notice, PageHeader, Select } from "@/components/ui";
import { Submit } from "@/components/submit";
import { SettingsTabs } from "@/components/settings-tabs";
import { requestNumber } from "../../actions";
import { serviceAllowed } from "@/lib/domain/plans";

const FWD: Record<string, string> = {
  telekom: "Telekom Festnetz: *61*<Nummer># (bei Nichtmelden), *67*<Nummer># (bei Besetzt), *21*<Nummer># (immer). Abschalten: #21#",
  vodafone: "Vodafone: **61*<Nummer>*11*20# (nach 20 Sek.), **67*<Nummer># (besetzt). Abschalten: ##002#",
  o2: "O2: **61*<Nummer>*11*20#, **67*<Nummer>#. Abschalten: ##002#",
  fritzbox: "FRITZ!Box: Telefonie → Rufbehandlung → Rufumleitung → neue Rufumleitung → Ziel = <Nummer>.",
};

export default async function PhonePage() {
  const { sb, restaurant } = await getSession();
  const [{ data: nums }, { data: sub }] = await Promise.all([
    sb.from("phone_numbers").select("*").eq("restaurant_id", restaurant!.id).neq("status", "released"),
    sb.from("subscriptions").select("*").eq("restaurant_id", restaurant!.id).maybeSingle(),
  ]);
  const n = nums?.[0];
  const canRequest = serviceAllowed(sub as any).allowed || sub?.status === "trialing";
  return (
    <div><PageHeader title="Einstellungen" /><SettingsTabs />
      {n ? (
        <Card className="space-y-3">
          <CardTitle>Ihre Nummer</CardTitle>
          {n.status === "active" ? (
            <>
              <p className="text-2xl font-semibold">{n.e164} <Badge tone="green">aktiv</Badge></p>
              {n.type === "forwarding_target" && n.request?.operator && (
                <Notice tone="blue"><b>Rufumleitung einrichten:</b> {FWD[n.request.operator]?.replaceAll("<Nummer>", n.e164.replace("+49", "0"))}<br />Die Codes können je Anschluss abweichen – im Zweifel beim Anbieter nachfragen. Danach Ihre alte Nummer anrufen und testen.</Notice>
              )}
            </>
          ) : (
            <Notice tone="amber">Ihre Nummer ist beantragt ({n.request?.mode === "forwarding" ? "für Rufumleitung" : "neue Nummer"}, Vorwahl {n.request?.area_code ? "0" + n.request.area_code : "–"}).
              Deutsche Nummern brauchen eine behördliche Prüfung (Adresse/Firma) – das dauert meist 1–3 Werktage. Wir melden uns per E-Mail.</Notice>
          )}
        </Card>
      ) : !canRequest ? (
        <Notice tone="amber">Bitte zuerst einen Tarif wählen (auch der Test reicht) – eine Nummer kostet laufend Geld.</Notice>
      ) : (
        <Card>
          <CardTitle>Telefonnummer einrichten</CardTitle>
          <p className="mb-4 text-sm text-zinc-600"><b>Empfohlen: Rufumleitung.</b> Sie behalten Ihre bekannte Nummer (Google, Speisekarte). Wir geben Ihnen eine zweite Nummer, auf die Sie umleiten – z. B. nur wenn besetzt oder nach 20 Sekunden.</p>
          <form action={requestNumber} className="grid gap-4 sm:grid-cols-2">
            <Field label="Art"><Select name="mode" defaultValue="forwarding"><option value="forwarding">Rufumleitung von meiner Nummer (empfohlen)</option><option value="purchase">Neue Nummer nur für die Assistentin</option></Select></Field>
            <Field label="Ihr Anbieter (für die Anleitung)"><Select name="operator" defaultValue="telekom"><option value="telekom">Telekom</option><option value="vodafone">Vodafone</option><option value="o2">O2</option><option value="fritzbox">FRITZ!Box</option></Select></Field>
            <Field label="Gewünschte Vorwahl" hint="z. B. 030 für Berlin"><Input name="area_code" required inputMode="numeric" placeholder="030" /></Field>
            <Field label="Firmenname (laut Gewerbeanmeldung)"><Input name="business" required defaultValue={restaurant!.name} /></Field>
            <Field label="Straße und Hausnummer"><Input name="street" required defaultValue={restaurant!.address_street ?? ""} /></Field>
            <div className="grid grid-cols-[110px_1fr] gap-2"><Field label="PLZ"><Input name="zip" required defaultValue={restaurant!.address_zip ?? ""} /></Field><Field label="Ort"><Input name="city" required defaultValue={restaurant!.address_city ?? ""} /></Field></div>
            <p className="text-xs text-zinc-500 sm:col-span-2">Die Bundesnetzagentur verlangt für deutsche Ortsnummern eine Adresse im Ortsnetz. Die Adresse wird nur dafür an unseren Telefonanbieter (Twilio) übermittelt.</p>
            <div className="sm:col-span-2"><Submit>Nummer beantragen</Submit></div>
          </form>
        </Card>
      )}
    </div>
  );
}
