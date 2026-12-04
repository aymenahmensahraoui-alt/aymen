import { notFound } from "next/navigation";
import { Logo } from "@/components/logo";
import { Notice } from "@/components/ui";

const DOCS: Record<string, { title: string; body: string[] }> = {
  impressum: { title: "Impressum", body: ["Angaben gemäß § 5 DDG: [Firmenname, Anschrift, Vertretungsberechtigte, Registergericht/-nummer, USt-IdNr., Kontakt] – vor dem Start ausfüllen."] },
  datenschutz: { title: "Datenschutzerklärung", body: [
    "Verantwortlicher für diese Website: [Firma]. Für Anrufe bei Restaurants ist das jeweilige Restaurant Verantwortlicher; wir verarbeiten im Auftrag (Art. 28 DSGVO).",
    "Unterauftragsverarbeiter: Supabase (Datenbank, EU/Frankfurt), Vercel (Hosting), Vapi (Sprach-KI), ElevenLabs (Stimme), Deepgram (Spracherkennung), OpenAI (Sprachmodell), Twilio (Telefonie), HighLevel (SMS/WhatsApp), Stripe (Zahlung). Übermittlungen in die USA auf Grundlage des EU-US Data Privacy Framework bzw. Standardvertragsklauseln – im Einzelnen prüfen.",
    "Anrufer werden zu Beginn jedes Gesprächs informiert, dass sie mit einer KI sprechen. Audioaufnahmen sind standardmäßig deaktiviert. Gesprächsverläufe werden nach der vom Restaurant gewählten Frist (Standard 90 Tage) gelöscht.",
    "Rechte: Auskunft, Berichtigung, Löschung, Einschränkung, Datenübertragbarkeit, Widerspruch, Beschwerde bei einer Aufsichtsbehörde.",
  ] },
  agb: { title: "Allgemeine Geschäftsbedingungen", body: ["Angebot richtet sich ausschließlich an Unternehmer (§ 14 BGB). Laufzeit monatlich, kündbar zum Ende des Abrechnungszeitraums. Testphase 7 Tage, endet automatisch in einem bezahlten Tarif, wenn nicht vorher gekündigt. [Vollständigen Text vom Anwalt erstellen lassen.]"] },
  avv: { title: "Auftragsverarbeitungsvertrag (AVV)", body: ["Vertrag nach Art. 28 DSGVO zwischen dem Restaurant (Verantwortlicher) und uns (Auftragsverarbeiter): Gegenstand, Dauer, Art der Daten (Telefonnummer, Name, Bestellung, Gesprächsinhalt), technische und organisatorische Maßnahmen, Unterauftragsverarbeiter-Liste. [Vollständigen Text vom Anwalt erstellen lassen.]"] },
};

export default async function Legal({ params }: { params: Promise<{ doc: string }> }) {
  const { doc } = await params;
  const d = DOCS[doc];
  if (!d) notFound();
  return (
    <div className="mx-auto max-w-3xl space-y-4 px-6 py-10">
      <Logo />
      <h1 className="text-3xl font-bold">{d.title}</h1>
      <Notice tone="amber">Entwurf – muss vor dem Start von einem Rechtsanwalt geprüft und vervollständigt werden.</Notice>
      {d.body.map((p, i) => <p key={i} className="text-zinc-700">{p}</p>)}
    </div>
  );
}
export function generateStaticParams() {
  return Object.keys(DOCS).map((doc) => ({ doc }));
}
