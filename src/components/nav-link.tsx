"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
export function NavLink({ href, children }: { href: string; children: React.ReactNode }) {
  const p = usePathname();
  const exact = href === "/dashboard" || href === "/dashboard/settings";
  const active = exact ? p === href : p.startsWith(href);
  return <Link href={href} className={cn("block rounded-lg px-3 py-2 text-sm", active ? "bg-emerald-50 font-medium text-emerald-800" : "text-zinc-600 hover:bg-zinc-100")}>{children}</Link>;
}
