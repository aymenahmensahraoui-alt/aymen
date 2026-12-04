/** GDPR Art. 20 export: everything the owner can see (RLS), as one JSON download. */
import { NextResponse } from "next/server";
import { getSession } from "@/lib/supabase/server";
import { audit } from "@/lib/supabase/admin";

export async function GET() {
  const { sb, user, restaurant, profile } = await getSession();
  if (!user || !restaurant) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const rid = restaurant.id;
  const tables = ["restaurant_settings", "menus", "faqs", "phone_numbers", "calls", "call_transcripts", "orders", "reservations", "subscriptions"] as const;
  const out: Record<string, unknown> = { exported_at: new Date().toISOString(), user: { id: user.id, email: user.email, profile }, restaurant };
  for (const t of tables) out[t] = (await sb.from(t).select("*").eq("restaurant_id", rid)).data;
  await audit(rid, `user:${user.id}`, "data.exported");
  return new NextResponse(JSON.stringify(out, null, 2), {
    headers: { "content-type": "application/json", "content-disposition": `attachment; filename="restaurantvoice-export-${new Date().toISOString().slice(0, 10)}.json"` },
  });
}
