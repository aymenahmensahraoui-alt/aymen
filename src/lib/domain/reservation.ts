/**
 * Reservation availability. Capacity model V1 (simple, explained to the owner):
 *   "max guests that can sit at the same time" = reservation_capacity_per_slot.
 * A new booking fits if, for its whole duration, already booked guests + new party <= capacity,
 * and the restaurant is open at the start and still open 30 min before the end of the slot
 * (we only require it to be open at the start; long dinners may run past closing).
 */
import { isOpenAt, localParts, type Closure, type OpeningHours } from "./hours";

export type Booking = { starts_at: Date; ends_at: Date; party_size: number };

export function overlaps(a: Booking, start: Date, end: Date) {
  return a.starts_at < end && a.ends_at > start;
}

export function guestsAt(bookings: Booking[], start: Date, end: Date) {
  // max concurrent guests in [start,end) — check at every boundary inside the window
  const points = [start, ...bookings.flatMap((b) => [b.starts_at, b.ends_at])].filter((t) => t >= start && t < end);
  let max = 0;
  for (const t of points) {
    const n = bookings.filter((b) => b.starts_at <= t && b.ends_at > t).reduce((s, b) => s + b.party_size, 0);
    max = Math.max(max, n);
  }
  return max;
}

export function checkSlot(args: {
  start: Date;
  partySize: number;
  durationMin: number;
  capacity: number;
  bookings: Booking[];
  hours: OpeningHours;
  closures: Closure[];
  timeZone: string;
  now?: Date;
}): { ok: true; end: Date } | { ok: false; reason: "past" | "closed" | "full" | "too_big" } {
  const now = args.now ?? new Date();
  const end = new Date(args.start.getTime() + args.durationMin * 60000);
  if (args.start.getTime() < now.getTime() + 15 * 60000) return { ok: false, reason: "past" };
  if (args.partySize > args.capacity) return { ok: false, reason: "too_big" };
  if (!isOpenAt(args.hours, args.closures, args.start, args.timeZone).open) return { ok: false, reason: "closed" };
  if (guestsAt(args.bookings, args.start, end) + args.partySize > args.capacity) return { ok: false, reason: "full" };
  return { ok: true, end };
}

/** Suggest up to `max` alternative start times on the same local day (±2h, 15-min steps). */
export function alternatives(args: Parameters<typeof checkSlot>[0], max = 3): Date[] {
  const out: Date[] = [];
  const day = localParts(args.start, args.timeZone).isoDate;
  for (let k = 1; k <= 8 && out.length < max; k++) {
    for (const sign of [1, -1]) {
      const t = new Date(args.start.getTime() + sign * k * 15 * 60000);
      if (localParts(t, args.timeZone).isoDate !== day) continue;
      if (checkSlot({ ...args, start: t }).ok) out.push(t);
      if (out.length >= max) break;
    }
  }
  return out.sort((a, b) => a.getTime() - b.getTime());
}
