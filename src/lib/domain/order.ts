/**
 * Order pricing — prices ALWAYS come from the database, never from the LLM.
 * The voice agent only sends menu ids, quantities and chosen option names.
 */

export type MenuOption = { name: string; choices: { name: string; price_delta_cents?: number }[] };
export type MenuItem = {
  id: string;
  name: string;
  category: string;
  price_cents: number;
  options: MenuOption[];
  tags: string[];
  allergens: string[];
  is_available: boolean;
};
export type RequestedItem = { menu_id: string; qty: number; options?: Record<string, string>; note?: string };
export type PricedItem = {
  menu_id: string;
  name: string;
  qty: number;
  options: Record<string, string>;
  unit_price_cents: number;
  line_total_cents: number;
  note?: string;
};

export type DeliveryRules = {
  pickup_enabled: boolean;
  delivery_enabled: boolean;
  delivery_zips: string[];
  delivery_min_order_cents: number;
  delivery_fee_cents: number;
};

export class OrderError extends Error {
  constructor(public code: string, message: string) {
    super(message);
  }
}

export function priceOrder(
  menu: MenuItem[],
  requested: RequestedItem[],
  type: "pickup" | "delivery",
  rules: DeliveryRules,
  deliveryZip?: string,
) {
  if (!requested.length) throw new OrderError("empty", "Die Bestellung ist leer.");
  if (requested.length > 30) throw new OrderError("too_many", "Zu viele Positionen.");
  const byId = new Map(menu.map((m) => [m.id, m]));
  const items: PricedItem[] = requested.map((r) => {
    const m = byId.get(r.menu_id);
    if (!m) throw new OrderError("unknown_item", `Gericht ${r.menu_id} existiert nicht.`);
    if (!m.is_available) throw new OrderError("unavailable", `${m.name} ist heute leider nicht verfügbar.`);
    if (!Number.isInteger(r.qty) || r.qty < 1 || r.qty > 50) throw new OrderError("bad_qty", `Ungültige Menge für ${m.name}.`);
    let unit = m.price_cents;
    const chosen: Record<string, string> = {};
    for (const [optName, choiceName] of Object.entries(r.options ?? {})) {
      const opt = m.options.find((o) => o.name.toLowerCase() === optName.toLowerCase());
      if (!opt) throw new OrderError("bad_option", `${m.name} hat keine Option "${optName}".`);
      const ch = opt.choices.find((c) => c.name.toLowerCase() === String(choiceName).toLowerCase());
      if (!ch) throw new OrderError("bad_choice", `"${choiceName}" ist für ${opt.name} nicht möglich.`);
      unit += ch.price_delta_cents ?? 0;
      chosen[opt.name] = ch.name;
    }
    return { menu_id: m.id, name: m.name, qty: r.qty, options: chosen, unit_price_cents: unit, line_total_cents: unit * r.qty, note: r.note };
  });
  const subtotal = items.reduce((s, i) => s + i.line_total_cents, 0);

  let fee = 0;
  if (type === "pickup") {
    if (!rules.pickup_enabled) throw new OrderError("no_pickup", "Abholung ist nicht möglich.");
  } else {
    if (!rules.delivery_enabled) throw new OrderError("no_delivery", "Lieferung bieten wir nicht an.");
    const zip = (deliveryZip ?? "").trim();
    if (!/^\d{5}$/.test(zip)) throw new OrderError("bad_zip", "Bitte eine gültige Postleitzahl angeben.");
    if (rules.delivery_zips.length && !rules.delivery_zips.includes(zip))
      throw new OrderError("zip_out_of_area", `Nach ${zip} liefern wir leider nicht.`);
    if (subtotal < rules.delivery_min_order_cents)
      throw new OrderError("below_minimum", `Mindestbestellwert für Lieferung: ${formatEuro(rules.delivery_min_order_cents)}.`);
    fee = rules.delivery_fee_cents;
  }
  return { items, subtotal_cents: subtotal, delivery_fee_cents: fee, total_cents: subtotal + fee };
}

export function formatEuro(cents: number, locale = "de-DE") {
  return new Intl.NumberFormat(locale, { style: "currency", currency: "EUR" }).format(cents / 100);
}

/** Simple fuzzy search over the menu for the get_menu tool. */
export function searchMenu(menu: MenuItem[], q?: { query?: string; category?: string; tags?: string[] }, limit = 15) {
  const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "");
  const words = q?.query ? norm(q.query).split(/\s+/).filter((w) => w.length > 1) : [];
  return menu
    .filter((m) => m.is_available)
    .filter((m) => !q?.category || norm(m.category).includes(norm(q.category)))
    .filter((m) => !q?.tags?.length || q.tags.every((t) => m.tags.includes(t)))
    .map((m) => {
      const hay = norm(`${m.name} ${m.category}`);
      const score = words.length ? words.filter((w) => hay.includes(w)).length : 1;
      return { m, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ m }) => ({
      id: m.id,
      name: m.name,
      category: m.category,
      price: formatEuro(m.price_cents),
      options: m.options.map((o) => `${o.name}: ${o.choices.map((c) => c.name + (c.price_delta_cents ? ` (+${formatEuro(c.price_delta_cents)})` : "")).join(" / ")}`),
      tags: m.tags,
      allergens: m.allergens,
    }));
}
