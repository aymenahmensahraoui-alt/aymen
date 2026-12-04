/** Daily: deletes data past its retention date (SPEC §4.6). Recordings are removed from Storage too. */
import { NextResponse } from "next/server";
import { cronAuthorized } from "@/lib/cron";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (!cronAuthorized(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const db = supabaseAdmin();
  const now = new Date().toISOString();
  // recordings: per-restaurant retention
  const { data: settings } = await db.from("restaurant_settings").select("restaurant_id,recording_retention_days");
  let recordings = 0;
  for (const s of settings ?? []) {
    const cutoff = new Date(Date.now() - s.recording_retention_days * 86400000).toISOString();
    const { data: old } = await db.from("calls").select("id,recording_path").eq("restaurant_id", s.restaurant_id).not("recording_path", "is", null).lt("created_at", cutoff);
    if (old?.length) {
      await db.storage.from("recordings").remove(old.map((c) => c.recording_path!));
      await db.from("calls").update({ recording_path: null }).in("id", old.map((c) => c.id));
      recordings += old.length;
    }
  }
  const del = async (t: string) => (await db.from(t).delete({ count: "exact" }).lt("delete_after", now)).count ?? 0;
  const result = {
    recordings,
    call_transcripts: await del("call_transcripts"),
    orders: await del("orders"),
    reservations: await del("reservations"),
    calls: await del("calls"),
    outbox: (await db.from("outbox_events").delete({ count: "exact" }).eq("status", "sent").lt("created_at", new Date(Date.now() - 30 * 86400000).toISOString())).count ?? 0,
  };
  return NextResponse.json(result);
}
