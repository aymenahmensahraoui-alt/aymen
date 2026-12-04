/**
 * Single Server URL for Vapi: assistant-request, tool-calls, status-update, end-of-call-report.
 * 1) verify signature on the RAW body  2) handle  3) answer fast (tool p95 target < 800 ms).
 */
import { NextResponse, after } from "next/server";
import { dispatchOutbox } from "@/lib/ghl";
import { verifyVapiRequest } from "@/lib/vapi/verify";
import { handleVapiMessage } from "@/lib/vapi/server";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const preferredRegion = "fra1";

async function storeRecording(path: string, url: string) {
  const res = await fetch(url);
  if (!res.ok) return false;
  const { error } = await supabaseAdmin().storage.from("recordings").upload(path, await res.arrayBuffer(), {
    contentType: res.headers.get("content-type") ?? "audio/wav",
    upsert: true,
  });
  return !error;
}

export async function POST(req: Request) {
  const raw = await req.text();
  if (!verifyVapiRequest(req.headers, raw, process.env.VAPI_SERVER_SECRET)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "bad json" }, { status: 400 });
  }
  try {
    const out = await handleVapiMessage(supabaseAdmin(), body as Record<string, unknown>, { storeRecording });
    // send queued WhatsApp/SMS right after answering Vapi (never delays the live call)
    after(() => dispatchOutbox(supabaseAdmin()).catch((e) => console.error("[outbox]", e.message)));
    return NextResponse.json(out);
  } catch (e) {
    console.error("[vapi server]", (e as Error).message);
    return NextResponse.json({ error: "internal" }, { status: 500 });
  }
}
