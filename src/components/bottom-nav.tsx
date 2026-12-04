"use client";
/** Mobile-only bottom tab bar (app feel on phones / PWA). Hidden from md up, where the sidebar is used. */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDays, LayoutDashboard, Menu, PhoneCall, ShoppingBag } from "lucide-react";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "/dashboard", label: "Übersicht", icon: LayoutDashboard, exact: true },
  { href: "/dashboard/orders", label: "Bestellungen", icon: ShoppingBag },
  { href: "/dashboard/reservations", label: "Tische", icon: CalendarDays },
  { href: "/dashboard/calls", label: "Anrufe", icon: PhoneCall },
  { href: "/dashboard/more", label: "Mehr", icon: Menu },
];
const MORE = ["/dashboard/more", "/dashboard/menu", "/dashboard/faq", "/dashboard/settings", "/dashboard/billing", "/dashboard/account"];

export function BottomNav() {
  const p = usePathname();
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-zinc-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
      {TABS.map(({ href, label, icon: Icon, exact }) => {
        const active = href === "/dashboard/more" ? MORE.some((m) => p.startsWith(m)) : exact ? p === href : p.startsWith(href);
        return (
          <Link key={href} href={href} className={cn("flex flex-col items-center gap-0.5 py-2 text-[11px]", active ? "text-emerald-700" : "text-zinc-500")}>
            <Icon className="h-5 w-5" strokeWidth={active ? 2.4 : 1.8} />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
