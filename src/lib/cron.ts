/** Cron endpoints are called by Vercel Cron or Supabase pg_cron+pg_net with `Authorization: Bearer ${CRON_SECRET}`. */
import { timingSafeEqual } from "node:crypto";
export function cronAuthorized(req: Request) {
  const s = process.env.CRON_SECRET;
  const h = req.headers.get("authorization") ?? "";
  if (!s || !h.startsWith("Bearer ")) return false;
  const a = Buffer.from(h.slice(7));
  const b = Buffer.from(s);
  return a.length === b.length && timingSafeEqual(a, b);
}
