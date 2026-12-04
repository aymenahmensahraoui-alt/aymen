/** Parses the simple options syntax used in the menu form. */
/** "Größe: klein, groß +2,00; Extra: Käse +1" -> options jsonb */
export function parseOptions(text: string) {
  return text
    .split(";")
    .map((g) => g.trim())
    .filter(Boolean)
    .map((g) => {
      const [name, rest = ""] = g.split(":");
      return {
        name: name.trim(),
        choices: rest.split(/,(?!\d)/).map((c) => c.trim()).filter(Boolean).map((c) => {
          const m = c.match(/^(.*?)\s*\+\s*([\d.,]+)\s*€?$/);
          return m ? { name: m[1].trim(), price_delta_cents: Math.round(Number(m[2].replace(",", ".")) * 100) } : { name: c };
        }),
      };
    })
    .filter((o) => o.name && o.choices.length);
}


/** inverse, for editing */
export function formatOptions(opts: { name: string; choices: { name: string; price_delta_cents?: number }[] }[]) {
  return opts.map((o) => `${o.name}: ${o.choices.map((c) => c.name + (c.price_delta_cents ? ` +${(c.price_delta_cents / 100).toFixed(2).replace(".", ",")}` : "")).join(", ")}`).join("; ");
}
