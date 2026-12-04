import { NavLink } from "@/components/nav-link";
const T = [["/dashboard/settings", "Restaurant & Service"], ["/dashboard/settings/hours", "Öffnungszeiten"], ["/dashboard/settings/voice", "Stimme & Testanruf"], ["/dashboard/settings/phone", "Telefonnummer"], ["/dashboard/settings/privacy", "Datenschutz"]];
export function SettingsTabs() {
  return <nav className="mb-6 flex flex-wrap gap-1">{T.map(([h, l]) => <NavLink key={h} href={h}>{l}</NavLink>)}</nav>;
}
