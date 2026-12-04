/**
 * Opening hours logic (pure functions, no I/O -> easy to unit test).
 * Format stored in restaurant_settings.opening_hours:
 *   { "mon": [["11:30","14:30"],["17:30","22:00"]], "tue": [], ... }
 * A period may cross midnight: ["18:00","02:00"] means until 02:00 next day.
 * All times are local times in the restaurant's timezone (Europe/Berlin by default).
 */

export const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
export type Day = (typeof DAYS)[number];
export type Period = [string, string];
export type OpeningHours = Partial<Record<Day, Period[]>>;
export type Closure = { date: string; note?: string };

export const DAY_LABEL_DE: Record<Day, string> = {
  mon: "Montag", tue: "Dienstag", wed: "Mittwoch", thu: "Donnerstag", fri: "Freitag", sat: "Samstag", sun: "Sonntag",
};

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

export function isValidPeriod(p: unknown): p is Period {
  return Array.isArray(p) && p.length === 2 && HHMM.test(p[0]) && HHMM.test(p[1]) && p[0] !== p[1];
}

export function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

/** Local wall-clock parts of `date` in `timeZone` (uses Intl, handles DST). */
export function localParts(date: Date, timeZone: string) {
  const f = new Intl.DateTimeFormat("en-GB", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "short", hourCycle: "h23",
  });
  const parts = Object.fromEntries(f.formatToParts(date).map((p) => [p.type, p.value]));
  const dayIndex = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(parts.weekday);
  return {
    isoDate: `${parts.year}-${parts.month}-${parts.day}`,
    day: DAYS[dayIndex],
    minutes: Number(parts.hour) * 60 + Number(parts.minute),
    hhmm: `${parts.hour}:${parts.minute}`,
  };
}

function prevDay(d: Day): Day {
  return DAYS[(DAYS.indexOf(d) + 6) % 7];
}

function prevIsoDate(iso: string): string {
  const t = new Date(iso + "T12:00:00Z");
  t.setUTCDate(t.getUTCDate() - 1);
  return t.toISOString().slice(0, 10);
}

/** Is the restaurant open at `date`? Returns the matching period end (local HH:MM) if open. */
export function isOpenAt(
  hours: OpeningHours,
  closures: Closure[],
  date: Date,
  timeZone = "Europe/Berlin",
): { open: boolean; until?: string } {
  const { isoDate, day, minutes } = localParts(date, timeZone);
  const closed = new Set(closures.map((c) => c.date));

  // periods of today
  if (!closed.has(isoDate)) {
    for (const p of hours[day] ?? []) {
      if (!isValidPeriod(p)) continue;
      const s = toMinutes(p[0]);
      const e = toMinutes(p[1]);
      if (e > s ? minutes >= s && minutes < e : minutes >= s) return { open: true, until: p[1] };
    }
  }
  // overnight periods of yesterday that run past midnight
  if (!closed.has(prevIsoDate(isoDate))) {
    for (const p of hours[prevDay(day)] ?? []) {
      if (!isValidPeriod(p)) continue;
      const s = toMinutes(p[0]);
      const e = toMinutes(p[1]);
      if (e < s && minutes < e) return { open: true, until: p[1] };
    }
  }
  return { open: false };
}

/** Human readable week summary, used by the get_hours tool. */
export function weekSummary(hours: OpeningHours): Record<Day, string> {
  const out = {} as Record<Day, string>;
  for (const d of DAYS) {
    const ps = (hours[d] ?? []).filter(isValidPeriod);
    out[d] = ps.length ? ps.map((p) => `${p[0]}-${p[1]}`).join(", ") : "geschlossen";
  }
  return out;
}

/** Next opening time (local) within the next 7 days, e.g. {day:"tue", at:"11:30"}. */
export function nextOpening(hours: OpeningHours, closures: Closure[], date: Date, timeZone = "Europe/Berlin") {
  const { day, minutes, isoDate } = localParts(date, timeZone);
  const closed = new Set(closures.map((c) => c.date));
  let iso = isoDate;
  for (let i = 0; i < 8; i++) {
    const d = DAYS[(DAYS.indexOf(day) + i) % 7];
    if (!closed.has(iso)) {
      const starts = (hours[d] ?? []).filter(isValidPeriod).map((p) => p[0]).sort();
      const s = starts.find((t) => i > 0 || toMinutes(t) > minutes);
      if (s) return { day: d, date: iso, at: s };
    }
    const t = new Date(iso + "T12:00:00Z");
    t.setUTCDate(t.getUTCDate() + 1);
    iso = t.toISOString().slice(0, 10);
  }
  return null;
}

/**
 * Convert a local date + time in `timeZone` to a UTC Date.
 * Works across DST by correcting with the zone offset at that instant.
 */
export function zonedToUtc(isoDate: string, hhmm: string, timeZone = "Europe/Berlin"): Date {
  const guess = new Date(`${isoDate}T${hhmm}:00Z`);
  for (let i = 0; i < 2; i++) {
    const lp = localParts(guess, timeZone);
    const diffMin = (Date.parse(`${lp.isoDate}T${lp.hhmm}:00Z`) - Date.parse(`${isoDate}T${hhmm}:00Z`)) / 60000;
    guess.setUTCMinutes(guess.getUTCMinutes() - diffMin);
  }
  return guess;
}
