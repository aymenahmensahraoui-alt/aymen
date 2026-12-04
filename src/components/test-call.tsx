"use client";
/**
 * Browser test call via @vapi-ai/web (docs.vapi.ai/quickstart/web): new Vapi(publicKey).start(assistantId).
 * Web calls are marked is_test on the server: no SMS/WhatsApp is sent and minutes are not billed.
 */
import { useEffect, useRef, useState } from "react";
import { Button, Notice } from "@/components/ui";

type Line = { role: string; text: string };

export function TestCall({ assistantId }: { assistantId: string | null }) {
  const key = process.env.NEXT_PUBLIC_VAPI_PUBLIC_KEY;
  const vapiRef = useRef<any>(null);
  const [state, setState] = useState<"idle" | "connecting" | "live" | "ended" | "error">("idle");
  const [lines, setLines] = useState<Line[]>([]);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => () => vapiRef.current?.stop?.(), []);

  if (!key || !assistantId)
    return (
      <Notice tone="blue">
        Der Testanruf ist bereit, sobald Vapi verbunden ist (<code>NEXT_PUBLIC_VAPI_PUBLIC_KEY</code>, <code>VAPI_PRIVATE_KEY</code>, <code>VAPI_TOOL_IDS</code>) und die Stimme gespeichert wurde.
      </Notice>
    );

  async function start() {
    setErr(null);
    setLines([]);
    setState("connecting");
    try {
      const { default: Vapi } = await import("@vapi-ai/web");
      const v = new Vapi(key!);
      vapiRef.current = v;
      v.on("call-start", () => setState("live"));
      v.on("call-end", () => setState("ended"));
      v.on("error", (e: any) => { setErr(String(e?.error?.message ?? e?.message ?? "Fehler")); setState("error"); });
      v.on("message", (m: any) => {
        if (m.type === "transcript" && m.transcriptType === "final") setLines((l) => [...l, { role: m.role, text: m.transcript }]);
      });
      await v.start(assistantId!);
    } catch (e) {
      setErr((e as Error).message);
      setState("error");
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        {state === "live" || state === "connecting" ? (
          <Button variant="destructive" onClick={() => vapiRef.current?.stop()}>Auflegen</Button>
        ) : (
          <Button onClick={start}>🎙️ Testanruf im Browser starten</Button>
        )}
        <span className="text-sm text-zinc-500">{{ idle: "Mikrofon wird benötigt", connecting: "Verbinde …", live: "Live – sprechen Sie jetzt", ended: "Beendet", error: "Fehler" }[state]}</span>
      </div>
      <p className="text-xs text-zinc-500">Ideen: „Ich möchte zwei Pizza Margherita abholen“, „Tisch für 4 am Samstag um 19 Uhr“, „Merhaba, açık mısınız?“</p>
      {err && <Notice tone="red">{err}</Notice>}
      {lines.length > 0 && (
        <div className="max-h-72 space-y-1 overflow-y-auto rounded-lg bg-zinc-50 p-3 text-sm">
          {lines.map((l, i) => <p key={i}><b>{l.role === "user" ? "Sie" : "Assistentin"}:</b> {l.text}</p>)}
        </div>
      )}
    </div>
  );
}
