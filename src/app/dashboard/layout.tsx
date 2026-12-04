import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/supabase/server";
import { Logo } from "@/components/logo";
import { NavLink } from "@/components/nav-link";
import { BottomNav } from "@/components/bottom-nav";
import { Notice } from "@/components/ui";
import { serviceAllowed } from "@/lib/domain/plans";

const NAV = [
  ["/dashboard", "Übersicht"], ["/dashboard/orders", "Bestellungen"], ["/dashboard/reservations", "Reservierungen"], ["/dashboard/calls", "Anrufe"],
  ["/dashboard/menu", "Speisekarte"], ["/dashboard/faq", "Häufige Fragen"], ["/dashboard/settings", "Einstellungen"], ["/dashboard/billing", "Tarif & Rechnungen"], ["/dashboard/account", "Konto"],
];

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { sb, user, restaurant, profile } = await getSession();
  if (!user) redirect("/login");
  if (!restaurant) redirect("/onboarding");
  const { data: sub } = await sb.from("subscriptions").select("*").eq("restaurant_id", restaurant.id).maybeSingle();
  const gate = serviceAllowed(sub as any);

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <aside className="sticky top-0 z-30 flex items-center justify-between border-b border-zinc-200 bg-white/95 px-4 py-3 backdrop-blur md:static md:block md:w-60 md:border-b-0 md:border-r md:p-4">
        <Logo href="/dashboard" />
        <p className="truncate text-xs text-zinc-500 md:mt-3">{restaurant.name}</p>
        <nav className="mt-4 hidden md:block md:space-y-1">{NAV.map(([h, l]) => <NavLink key={h} href={h}>{l}</NavLink>)}</nav>
        {profile?.role === "admin" && <Link href="/admin" className="mt-4 block px-3 text-xs text-zinc-400 hover:text-zinc-700">Admin →</Link>}
      </aside>
      <main className="flex-1 p-4 pb-24 md:p-8">
        {restaurant.onboarding_step < 5 && (
          <div className="mb-4"><Notice tone="blue">Einrichtung noch nicht fertig – <Link className="font-medium underline" href="/onboarding">jetzt fortsetzen</Link>.</Notice></div>
        )}
        {!gate.allowed && restaurant.onboarding_step >= 5 && (
          <div className="mb-4"><Notice tone="amber">
            {gate.reason === "trial_minutes_used" ? "Die Testminuten sind aufgebraucht." : gate.reason === "payment_failed" ? "Die letzte Zahlung ist fehlgeschlagen." : "Kein aktiver Tarif."}{" "}
            Die Assistentin leitet Anrufe gerade nur weiter. <Link className="font-medium underline" href="/dashboard/billing">Tarif verwalten</Link>
          </Notice></div>
        )}
        {children}
      </main>
      <BottomNav />
    </div>
  );
}
