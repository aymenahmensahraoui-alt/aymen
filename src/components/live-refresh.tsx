"use client";
/** Refreshes server data when orders/reservations/calls change (Supabase Realtime) + every 20 s as fallback. */
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/client";

export function LiveRefresh({ restaurantId, tables = ["orders"], sound = false }: { restaurantId: string; tables?: string[]; sound?: boolean }) {
  const router = useRouter();
  useEffect(() => {
    const sb = supabaseBrowser();
    const ch = sb.channel(`rv-${restaurantId}`);
    for (const t of tables) {
      ch.on("postgres_changes" as any, { event: "*", schema: "public", table: t, filter: `restaurant_id=eq.${restaurantId}` }, (p: any) => {
        if (sound && p.eventType === "INSERT") {
          try { new Audio("data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=").play(); } catch {}
        }
        router.refresh();
      });
    }
    ch.subscribe();
    const t = setInterval(() => router.refresh(), 20000);
    return () => { clearInterval(t); sb.removeChannel(ch); };
  }, [restaurantId, router, sound, tables]);
  return null;
}
