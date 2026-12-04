import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
export function fmtDateTime(iso: string | null | undefined, tz = "Europe/Berlin") {
  if (!iso) return "–";
  return new Intl.DateTimeFormat("de-DE", { timeZone: tz, dateStyle: "short", timeStyle: "short" }).format(new Date(iso));
}
export function fmtDuration(sec: number | null | undefined) {
  if (!sec) return "–";
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")} min`;
}
