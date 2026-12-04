# RestaurantVoice AI

KI-Telefonassistentin für Restaurants (Deutschland). Nimmt Anrufe 24/7 an – Bestellungen, Reservierungen, Fragen – in DE/EN/FR/AR/TR.
Spezifikation: [`SPEC.md`](./SPEC.md).

**Stack:** Next.js 15 (App Router, TS, Tailwind) · Supabase (Postgres + RLS + Auth + Storage) · Vapi (Voice) · ElevenLabs (Stimmen) · Twilio (DE-Nummern) · Stripe (Abos) · GoHighLevel (WhatsApp/SMS) · Vercel (Hosting, fra1).

## Status (2026-12-04)

| Phase | Stand |
|---|---|
| 1 Foundation (Next.js, Schema, RLS, Auth) | ✅ fertig & getestet |
| 2 Dashboard + Onboarding | ✅ fertig & getestet |
| 3 Vapi (Server-URL, 8 Tools, Assistent pro Restaurant, Browser-Testanruf) | ✅ Code + Simulation getestet · ⏳ echter Anruf braucht Vapi-Keys |
| 4 Twilio (Nummer beantragen → Admin kauft + verbindet, Rufumleitung) | ✅ Code · ⏳ braucht Twilio + Regulatory Bundle |
| 5 GHL (Outbox → Workflow-Webhook → WhatsApp/SMS) | ✅ Code + Mock getestet · ⏳ Workflow in GHL anlegen |
| 6 Stripe (Checkout mit Karte + 7-Tage-Test, Portal, Webhooks, Minuten-Meter) | ✅ Code + signierte Webhooks getestet · ⏳ Test-Keys |
| 7 Admin, Löschfristen, DSGVO-Export/-Löschung | ✅ fertig & getestet |
| 8 PWA (installierbar, offline-Seite) | ✅ · Capacitor (App Stores) später |
| 9 Demo mit echten Restaurants | ⏳ nach Keys + Anwalt |

### Tests

```
npm test                 # 36 Unit-Tests (Öffnungszeiten inkl. DST/Mitternacht, Preise, Reservierungen, Tarife)
npm run test:db          # 20 RLS-Tests: Restaurant A sieht/ändert nie Daten von B
                         #   braucht TEST_DATABASE_URL (Supabase lokal: postgres://postgres:postgres@127.0.0.1:54322/postgres)
# Integration (echte Supabase-API): 15 simulierte Anruf-Tests + 5 Stripe-Webhook-Tests
TEST_SUPABASE_URL=http://127.0.0.1:54321 TEST_SUPABASE_SERVICE_KEY=<service_role> npm test
```
Zusätzlich lief ein Browser-E2E-Test (32/32): Registrierung → Onboarding → simulierter Anruf (türkische Bestellung, deutsche Reservierung) → Dashboard → Status „fertig“ → Gast fragt Status ab → zweites Restaurant sieht nichts → Konto löschen.

## Lokal starten

Voraussetzungen: Node 20+, Docker, [Supabase CLI](https://supabase.com/docs/guides/cli).

```bash
npm install
supabase init            # einmalig; behält supabase/migrations
supabase start           # lokale DB + Auth + Storage; gibt URL und Keys aus
supabase db reset        # spielt migrations + seed.sql ein
cp .env.example .env.local   # Werte aus `supabase start` eintragen
npm run dev              # http://localhost:3000
```
Admin werden: in Supabase Studio → Tabelle `users` → `role = admin` setzen.

## Produktion einrichten (Reihenfolge)

1. **Supabase**: Projekt in Region *Frankfurt* anlegen → `supabase link` → `supabase db push`. Auth → URL-Konfiguration: Site-URL + `https://<app>/auth/callback`.
2. **Vercel**: Repo importieren, alle Variablen aus `.env.example` setzen. Für kommerzielle Nutzung ist **Vercel Pro** nötig (Hobby ist nicht-kommerziell). Crons stehen in `vercel.json` (minütlich braucht Pro).
3. **Vapi**: API-Key anlegen; Custom Credential (HMAC oder Bearer) mit `VAPI_SERVER_SECRET` erstellen → `VAPI_CREDENTIAL_ID`. Dann `node --experimental-strip-types scripts/vapi-setup.mjs` → `VAPI_TOOL_IDS`. EU-Organisation: `VAPI_API_URL=https://api.eu.vapi.ai`.
4. **Stripe (Testmodus)**: `node --experimental-strip-types scripts/stripe-setup.mjs` → Price-IDs eintragen. Webhook-Endpoint `https://<app>/api/webhooks/stripe` mit den Events aus SPEC §8.3. Kundenportal in Stripe aktivieren.
5. **GoHighLevel**: Workflow mit Trigger „Inbound Webhook“ → URL als `GHL_WEBHOOK_URL`. Im Workflow nach `event` verzweigen (`order.created`, `reservation.created`, `sms.order_confirmation`, `order.ready`, `callback.requested` …) und WhatsApp/SMS senden. WhatsApp-Vorlagen bei Meta freigeben lassen.
6. **Twilio**: Account upgraden, pro Restaurant Regulatory Bundle + Address (Deutschland) anlegen, dann im Admin-Bereich „Kaufen & verbinden“.

## Architektur in einem Satz pro Teil

- `src/lib/domain/*` – reine Geschäftslogik ohne I/O (Öffnungszeiten, Preise, Reservierungen, Tarife). Am stärksten getestet.
- `src/lib/vapi/*` – Assistent-Konfiguration, Signaturprüfung, Tool-Handler, Nachrichten-Router. **Preise kommen immer aus der DB, nie vom LLM.** Das Restaurant wird aus der Anruf-Nummer bestimmt, nie aus Tool-Argumenten.
- `src/app/api/vapi/server` – eine Server-URL für alle Vapi-Events (HMAC-geprüft).
- `src/lib/ghl.ts` – Transactional Outbox: Anrufe warten nie auf GHL; Versand mit Retry/Backoff per Cron.
- `src/lib/billing/*` – Stripe-Status kommt nur aus Webhooks (idempotent über `webhook_events`).
- `supabase/migrations` – Schema, RLS, Trigger. Browser nutzt nur den Anon-Key; der Service-Key nur serverseitig.

## Offene Punkte / bewusst nicht gebaut

- Passwort-Bestätigung statt E-Mail-Link für die Kontolöschung (kein eigener Mail-Versand im Stack).
- WhatsApp-KI-Gespräche, Menü-Import per PDF, mehrere Nutzer pro Restaurant → V1.1/V2 (SPEC §13/14).
- Twilio Regulatory Bundles werden vom Admin in der Twilio-Konsole angelegt (API dafür in V2).
- Rechtstexte unter `/legal/*` sind **Entwürfe** – Anwalt nötig vor dem ersten zahlenden Kunden.
