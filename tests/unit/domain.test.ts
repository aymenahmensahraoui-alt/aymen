import { describe, expect, it } from "vitest";
import { isOpenAt, nextOpening, zonedToUtc, weekSummary, type OpeningHours } from "@/lib/domain/hours";
import { priceOrder, searchMenu, OrderError, type MenuItem } from "@/lib/domain/order";
import { toE164, maskPhone } from "@/lib/domain/phone";
import { checkSlot, alternatives } from "@/lib/domain/reservation";
import { serviceAllowed } from "@/lib/domain/plans";

const TZ = "Europe/Berlin";
const hours: OpeningHours = {
  mon: [["11:30", "14:30"], ["17:30", "22:00"]],
  fri: [["17:00", "02:00"]], // crosses midnight
  sat: [["12:00", "23:00"]],
};
const at = (date: string, time: string) => zonedToUtc(date, time, TZ);

describe("hours", () => {
  // 2026-12-07 is a Monday
  it("open in lunch period", () => expect(isOpenAt(hours, [], at("2026-12-07", "12:00"), TZ)).toEqual({ open: true, until: "14:30" }));
  it("closed between periods", () => expect(isOpenAt(hours, [], at("2026-12-07", "15:00"), TZ).open).toBe(false));
  it("closed exactly at end time", () => expect(isOpenAt(hours, [], at("2026-12-07", "22:00"), TZ).open).toBe(false));
  it("closed on day without hours", () => expect(isOpenAt(hours, [], at("2026-12-08", "12:00"), TZ).open).toBe(false));
  it("overnight: open Saturday 01:00 from Friday period", () =>
    expect(isOpenAt(hours, [], at("2026-12-12", "01:00"), TZ)).toEqual({ open: true, until: "02:00" }));
  it("overnight: Saturday 03:00 closed", () => expect(isOpenAt(hours, [], at("2026-12-12", "03:00"), TZ).open).toBe(false));
  it("special closure wins", () =>
    expect(isOpenAt(hours, [{ date: "2026-12-07" }], at("2026-12-07", "12:00"), TZ).open).toBe(false));
  it("DST summer time is handled (12:00 local in July = 10:00 UTC)", () =>
    expect(at("2026-07-06", "12:00").toISOString()).toBe("2026-07-06T10:00:00.000Z"));
  it("winter time (12:00 local in Dec = 11:00 UTC)", () =>
    expect(at("2026-12-07", "12:00").toISOString()).toBe("2026-12-07T11:00:00.000Z"));
  it("next opening after Monday close is Friday 17:00", () =>
    expect(nextOpening(hours, [], at("2026-12-07", "23:00"), TZ)).toMatchObject({ day: "fri", at: "17:00" }));
  it("week summary", () => expect(weekSummary(hours).tue).toBe("geschlossen"));
});

const menu: MenuItem[] = [
  { id: "m1", name: "Pizza Margherita", category: "Pizza", price_cents: 900, options: [{ name: "Größe", choices: [{ name: "klein" }, { name: "groß", price_delta_cents: 300 }] }], tags: ["vegetarian"], allergens: ["A", "G"], is_available: true },
  { id: "m2", name: "Döner Teller", category: "Döner", price_cents: 1250, options: [], tags: ["halal"], allergens: [], is_available: true },
  { id: "m3", name: "Lahmacun", category: "Türkisch", price_cents: 600, options: [], tags: [], allergens: [], is_available: false },
];
const rules = { pickup_enabled: true, delivery_enabled: true, delivery_zips: ["10115"], delivery_min_order_cents: 1500, delivery_fee_cents: 250 };

describe("order pricing (server-side only)", () => {
  it("prices options from DB", () => {
    const r = priceOrder(menu, [{ menu_id: "m1", qty: 2, options: { größe: "Groß" } }], "pickup", rules);
    expect(r.total_cents).toBe(2400);
    expect(r.items[0].options).toEqual({ Größe: "groß" });
  });
  it("two schnitzel-style lines sum correctly", () => {
    const r = priceOrder(menu, [{ menu_id: "m2", qty: 2 }, { menu_id: "m1", qty: 1 }], "pickup", rules);
    expect(r.subtotal_cents).toBe(2 * 1250 + 900);
  });
  it("delivery adds fee", () => {
    const r = priceOrder(menu, [{ menu_id: "m2", qty: 2 }], "delivery", rules, "10115");
    expect(r.total_cents).toBe(2750);
  });
  const err = (fn: () => unknown) => { try { fn(); } catch (e) { return (e as OrderError).code; } return "none"; };
  it("rejects unknown item", () => expect(err(() => priceOrder(menu, [{ menu_id: "x", qty: 1 }], "pickup", rules))).toBe("unknown_item"));
  it("rejects unavailable item", () => expect(err(() => priceOrder(menu, [{ menu_id: "m3", qty: 1 }], "pickup", rules))).toBe("unavailable"));
  it("rejects zip out of area", () => expect(err(() => priceOrder(menu, [{ menu_id: "m2", qty: 2 }], "delivery", rules, "80331"))).toBe("zip_out_of_area"));
  it("rejects below minimum", () => expect(err(() => priceOrder(menu, [{ menu_id: "m1", qty: 1 }], "delivery", rules, "10115"))).toBe("below_minimum"));
  it("rejects bad option", () => expect(err(() => priceOrder(menu, [{ menu_id: "m1", qty: 1, options: { Größe: "XXL" } }], "pickup", rules))).toBe("bad_choice"));
  it("rejects qty 0", () => expect(err(() => priceOrder(menu, [{ menu_id: "m1", qty: 0 }], "pickup", rules))).toBe("bad_qty"));
  it("rejects empty", () => expect(err(() => priceOrder(menu, [], "pickup", rules))).toBe("empty"));
  it("menu search finds by word and hides unavailable", () => {
    expect(searchMenu(menu, { query: "döner" }).map((m) => m.id)).toEqual(["m2"]);
    expect(searchMenu(menu, { query: "lahmacun" })).toEqual([]);
    expect(searchMenu(menu, { tags: ["halal"] }).map((m) => m.id)).toEqual(["m2"]);
  });
});

describe("phone", () => {
  it("normalizes German numbers", () => {
    expect(toE164("0151 234 567 89")).toBe("+4915123456789");
    expect(toE164("0049 30 1234567")).toBe("+49301234567");
    expect(toE164("+90 532 123 4567")).toBe("+905321234567");
    expect(toE164("abc")).toBeNull();
  });
  it("masks", () => expect(maskPhone("+4915123456789")).toBe("+49151 ••••• 89"));
});

describe("reservations", () => {
  const base = {
    partySize: 4, durationMin: 90, capacity: 10, hours, closures: [], timeZone: TZ, now: at("2026-12-01", "10:00"),
  };
  it("free slot ok", () => expect(checkSlot({ ...base, start: at("2026-12-07", "18:00"), bookings: [] }).ok).toBe(true));
  it("closed slot rejected", () => expect(checkSlot({ ...base, start: at("2026-12-08", "18:00"), bookings: [] })).toEqual({ ok: false, reason: "closed" }));
  it("full slot rejected", () => {
    const bookings = [{ starts_at: at("2026-12-07", "17:30"), ends_at: at("2026-12-07", "19:00"), party_size: 8 }];
    expect(checkSlot({ ...base, start: at("2026-12-07", "18:00"), bookings })).toEqual({ ok: false, reason: "full" });
  });
  it("past rejected", () => expect(checkSlot({ ...base, start: at("2026-11-30", "18:00"), bookings: [] })).toEqual({ ok: false, reason: "past" }));
  it("suggests alternatives", () => {
    const bookings = [{ starts_at: at("2026-12-07", "17:30"), ends_at: at("2026-12-07", "19:00"), party_size: 8 }];
    const alts = alternatives({ ...base, start: at("2026-12-07", "18:00"), bookings });
    expect(alts.length).toBeGreaterThan(0);
    for (const a of alts) expect(checkSlot({ ...base, start: a, bookings }).ok).toBe(true);
  });
});

describe("plans gating", () => {
  it("trial within minutes allowed", () => expect(serviceAllowed({ status: "trialing", used_minutes_period: 10 }).allowed).toBe(true));
  it("trial minutes used up", () => expect(serviceAllowed({ status: "trialing", used_minutes_period: 60 }).allowed).toBe(false));
  it("past_due within grace allowed", () =>
    expect(serviceAllowed({ status: "past_due", current_period_end: "2026-12-01T00:00:00Z" }, new Date("2026-12-04")).allowed).toBe(true));
  it("past_due after grace blocked", () =>
    expect(serviceAllowed({ status: "past_due", current_period_end: "2026-12-01T00:00:00Z" }, new Date("2026-12-20")).allowed).toBe(false));
  it("canceled blocked", () => expect(serviceAllowed({ status: "canceled" }).allowed).toBe(false));
  it("no sub blocked", () => expect(serviceAllowed(null).allowed).toBe(false));
});

import { parseOptions, formatOptions } from "@/lib/domain/menu-options";
describe("menu options syntax", () => {
  it("parses and formats round-trip", () => {
    const o = parseOptions("Größe: klein, groß +2,00; Extra: Käse +1");
    expect(o).toEqual([
      { name: "Größe", choices: [{ name: "klein" }, { name: "groß", price_delta_cents: 200 }] },
      { name: "Extra", choices: [{ name: "Käse", price_delta_cents: 100 }] },
    ]);
    expect(formatOptions(o)).toBe("Größe: klein, groß +2,00; Extra: Käse +1,00");
  });
});
