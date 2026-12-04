/** Phone helpers. Germany first; everything is stored as E.164 (+49...). */

export function toE164(raw: string | null | undefined, defaultCountry = "49"): string | null {
  if (!raw) return null;
  let s = raw.replace(/[\s\-()/.]/g, "");
  if (s.startsWith("00")) s = "+" + s.slice(2);
  if (s.startsWith("0")) s = `+${defaultCountry}` + s.slice(1);
  if (!s.startsWith("+")) s = `+${defaultCountry}` + s;
  return /^\+[1-9]\d{6,14}$/.test(s) ? s : null;
}

/** Mask for lists/logs: +49 151 ••••• 89 */
export function maskPhone(e164: string | null | undefined): string {
  if (!e164) return "unbekannt";
  return e164.slice(0, 6) + " ••••• " + e164.slice(-2);
}
