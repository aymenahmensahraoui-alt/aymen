import Link from "next/link";
import { Logo } from "@/components/logo";
import { buttonVariants, Card } from "@/components/ui";
import { PLANS, TRIAL_DAYS } from "@/lib/domain/plans";

const features = [
  ["Rund um die Uhr erreichbar", "Auch in der Stoßzeit, nach Feierabend und am Ruhetag – kein Anruf geht mehr verloren."],
  ["Fünf Sprachen", "Deutsch, Englisch, Französisch, Arabisch und Türkisch. Die Assistentin wechselt automatisch."],
  ["Bestellungen & Reservierungen", "Nimmt Bestellungen zur Abholung oder Lieferung auf und reserviert Tische nach Ihrer Kapazität."],
  ["Preise aus Ihrer Speisekarte", "Die KI erfindet keine Preise: Summen werden immer aus Ihrer Speisekarte berechnet."],
  ["WhatsApp & SMS", "Sie bekommen neue Bestellungen auf WhatsApp, Gäste eine SMS-Bestätigung."],
  ["DSGVO von Anfang an", "Server in der EU, Aufnahme standardmäßig aus, Löschfristen, Datenexport und Löschung per Klick."],
];

export default function Home() {
  return (
    <div>
      <header className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-4 sm:px-6 sm:py-5">
        <Logo />
        <nav className="flex items-center gap-2">
          <Link href="/login" className={buttonVariants({ variant: "ghost", size: "sm" })}>Anmelden</Link>
          <Link href="/signup" className={buttonVariants({ size: "sm", className: "hidden sm:inline-flex" })}>{TRIAL_DAYS} Tage testen</Link>
        </nav>
      </header>

      <section className="mx-auto max-w-6xl px-5 pb-16 pt-6 text-center sm:px-6 sm:pt-10">
        <p className="mb-3 inline-block rounded-full bg-emerald-100 px-3 py-1 text-xs font-medium text-emerald-800">KI-Telefonassistentin für Restaurants</p>
        <h1 className="mx-auto max-w-3xl text-3xl font-bold tracking-tight text-zinc-900 sm:text-5xl">Jeder Anruf wird angenommen. Auch wenn die Küche brennt.</h1>
        <p className="mx-auto mt-4 max-w-2xl text-lg text-zinc-600">
          Ihre digitale Mitarbeiterin nimmt Bestellungen und Reservierungen entgegen und beantwortet Fragen – in fünf Sprachen, 24/7.
          Einrichtung in wenigen Minuten, ohne Technik-Kenntnisse.
        </p>
        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <Link href="/signup" className={buttonVariants({ size: "lg" })}>Kostenlos testen</Link>
          <a href="#preise" className={buttonVariants({ size: "lg", variant: "outline" })}>Preise ansehen</a>
        </div>
        <p className="mt-3 text-xs text-zinc-500">{TRIAL_DAYS} Tage kostenlos · danach monatlich kündbar · Karte für den Test erforderlich</p>
      </section>

      <section className="mx-auto grid max-w-6xl gap-4 px-6 pb-16 sm:grid-cols-2 lg:grid-cols-3">
        {features.map(([t, d]) => (
          <Card key={t}><h3 className="font-semibold">{t}</h3><p className="mt-1 text-sm text-zinc-600">{d}</p></Card>
        ))}
      </section>

      <section id="preise" className="bg-white py-16">
        <div className="mx-auto max-w-6xl px-6">
          <h2 className="text-center text-3xl font-bold">Preise</h2>
          <p className="mt-2 text-center text-sm text-zinc-500">Alle Preise netto zzgl. MwSt. · monatlich kündbar</p>
          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {Object.entries(PLANS).map(([id, p]) => (
              <Card key={id} className={id === "pro" ? "border-emerald-500 ring-1 ring-emerald-500" : ""}>
                <h3 className="text-lg font-semibold">{p.name}</h3>
                <p className="mt-2"><span className="text-3xl font-bold">{p.priceEur} €</span><span className="text-zinc-500"> / Monat</span></p>
                <p className="mt-1 text-sm text-zinc-600">{p.includedMinutes} Gesprächsminuten inklusive, danach {String(p.overageCentsPerMin / 100).replace(".", ",")} €/Min.</p>
                <ul className="mt-4 space-y-1 text-sm text-zinc-700">{p.features.map((f) => <li key={f}>✓ {f}</li>)}</ul>
                <Link href="/signup" className={buttonVariants({ className: "mt-5 w-full", variant: id === "pro" ? "default" : "outline" })}>{TRIAL_DAYS} Tage testen</Link>
              </Card>
            ))}
          </div>
        </div>
      </section>

      <footer className="mx-auto flex max-w-6xl flex-wrap justify-between gap-3 px-6 py-8 text-sm text-zinc-500">
        <span>© {new Date().getFullYear()} RestaurantVoice</span>
        <span className="flex gap-4"><Link href="/legal/impressum">Impressum</Link><Link href="/legal/datenschutz">Datenschutz</Link><Link href="/legal/agb">AGB</Link><Link href="/legal/avv">AVV</Link></span>
      </footer>
    </div>
  );
}
