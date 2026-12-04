import Link from "next/link";
import { BookOpen, ChevronRight, CreditCard, HelpCircle, Phone, Settings, Shield, Clock, Mic, User } from "lucide-react";
import { getSession } from "@/lib/supabase/server";

const ITEMS = [
  ["/dashboard/menu", "Speisekarte", BookOpen], ["/dashboard/faq", "Häufige Fragen", HelpCircle],
  ["/dashboard/settings", "Restaurant & Service", Settings], ["/dashboard/settings/hours", "Öffnungszeiten", Clock],
  ["/dashboard/settings/voice", "Stimme & Testanruf", Mic], ["/dashboard/settings/phone", "Telefonnummer", Phone],
  ["/dashboard/settings/privacy", "Datenschutz", Shield], ["/dashboard/billing", "Tarif & Rechnungen", CreditCard],
  ["/dashboard/account", "Konto", User],
] as const;

export default async function More() {
  const { restaurant } = await getSession();
  return (
    <div className="space-y-4">
      <div><h1 className="text-2xl font-semibold">Mehr</h1><p className="text-sm text-zinc-500">{restaurant?.name}</p></div>
      <ul className="divide-y divide-zinc-100 overflow-hidden rounded-xl border border-zinc-200 bg-white">
        {ITEMS.map(([href, label, Icon]) => (
          <li key={href}><Link href={href} className="flex items-center gap-3 px-4 py-3.5 active:bg-zinc-50">
            <Icon className="h-5 w-5 text-emerald-700" /><span className="flex-1">{label}</span><ChevronRight className="h-4 w-4 text-zinc-400" />
          </Link></li>
        ))}
      </ul>
    </div>
  );
}
