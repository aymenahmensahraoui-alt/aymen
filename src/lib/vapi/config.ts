/**
 * Builds the Vapi assistant config for one restaurant (SPEC §6.1, option B: one saved assistant per restaurant).
 * Menu + hours are NOT baked into the prompt — the agent fetches them live via tools.
 *
 * Field names verified in docs.vapi.ai (Dec 2026):
 *  - transcriber {provider:"deepgram", model:"nova-3", language:"multi"}  (customization/multilingual)
 *  - artifactPlan.recordingEnabled (default TRUE at Vapi -> we always set it explicitly) (assistants/call-recording)
 *  - model.toolIds (tools created once with POST /tool)                    (tools/custom-tools)
 *  - server.url + server.credentialId                                      (server-url/end-of-call-report)
 * ⚠️ VERIFY: deepgram "multi" covers Arabic + Turkish? If not set VAPI_TRANSCRIBER_JSON to Gladia/Google.
 */

export type LangCode = "de" | "en" | "fr" | "ar" | "tr";
export const LANG_NAME: Record<LangCode, string> = { de: "German", en: "English", fr: "French", ar: "Arabic", tr: "Turkish" };

export type AssistantInput = {
  restaurant: { id: string; name: string; address_city?: string | null; timezone: string };
  settings: {
    agent_name: string;
    primary_language: LangCode;
    enabled_languages: string[];
    greeting_template?: string | null;
    recording_enabled: boolean;
    orders_enabled: boolean;
    reservations_enabled: boolean;
  };
  voice: { provider: string; provider_voice_id: string; model: string };
  serverUrl: string;
  credentialId?: string;
  toolIds: string[];
};

const DISCLOSURE: Record<LangCode, (agent: string, rest: string, rec: boolean) => string> = {
  de: (a, r, rec) => `Hallo, hier ist ${a}, die digitale KI-Assistentin von ${r}.${rec ? " Das Gespräch wird zur Qualitätssicherung aufgezeichnet – sagen Sie einfach „ohne Aufnahme“, wenn Sie das nicht möchten." : ""} Wie kann ich helfen?`,
  en: (a, r, rec) => `Hi, this is ${a}, the AI assistant of ${r}.${rec ? " This call is recorded for quality — just say “no recording” if you prefer." : ""} How can I help?`,
  fr: (a, r, rec) => `Bonjour, ici ${a}, l'assistante IA de ${r}.${rec ? " L'appel est enregistré pour la qualité — dites « sans enregistrement » si vous préférez." : ""} Comment puis-je vous aider ?`,
  ar: (a, r, rec) => `مرحباً، معك ${a}، المساعدة الذكية لمطعم ${r}.${rec ? " يتم تسجيل المكالمة لضمان الجودة، قل «بدون تسجيل» إذا لا تريد ذلك." : ""} كيف أقدر أساعدك؟`,
  tr: (a, r, rec) => `Merhaba, ben ${a}, ${r} restoranının yapay zekâ asistanıyım.${rec ? " Görüşme kalite için kaydediliyor — istemiyorsanız “kayıtsız” deyin." : ""} Size nasıl yardımcı olabilirim?`,
};

export function firstMessage(input: AssistantInput) {
  const s = input.settings;
  if (s.greeting_template?.trim()) {
    // owner text + mandatory AI disclosure (EU AI Act Art. 50) — disclosure cannot be removed
    const disclosure = s.primary_language === "de" ? "Ich bin eine KI-Assistentin." : "I am an AI assistant.";
    return `${s.greeting_template.trim()} ${disclosure}`;
  }
  return DISCLOSURE[s.primary_language](s.agent_name, input.restaurant.name, s.recording_enabled);
}

export function systemPrompt(input: AssistantInput) {
  const s = input.settings;
  const langs = s.enabled_languages.filter((l): l is LangCode => l in LANG_NAME).map((l) => LANG_NAME[l]).join(", ");
  return [
    `You are ${s.agent_name}, the phone assistant of the restaurant "${input.restaurant.name}"${input.restaurant.address_city ? ` in ${input.restaurant.address_city}` : ""}.`,
    `You are an AI. Never pretend to be human. If asked, say you are an AI assistant.`,
    `Languages you may speak: ${langs}. Always answer in the caller's language. If the caller switches language, switch too.`,
    `If the caller speaks a language you may not use, politely continue in ${LANG_NAME[s.primary_language]} or English.`,
    `Speak briefly and naturally: 1-2 short sentences per turn, no lists, no markdown, say prices like "neun Euro fünfzig".`,
    `Arabic callers may speak a dialect: answer in simple Modern Standard Arabic.`,
    ``,
    `FACTS: Never invent dishes, prices, allergens, opening hours, addresses or availability. Use the tools:`,
    `get_menu (search dishes), get_hours, get_location (address and FAQ answers like parking, wifi, toilet code).`,
    `Prices and totals come ONLY from tool results.`,
    s.orders_enabled
      ? `ORDERS: collect dishes (use menu ids from get_menu), pickup or delivery (delivery needs street, house number, zip), customer name. Read back the full order and total, wait for a clear "yes", THEN call create_order. Tell the order number slowly.`
      : `ORDERS: this restaurant does not take phone orders. Offer to transfer.`,
    s.reservations_enabled
      ? `RESERVATIONS: collect date, time, number of people, name. Confirm, then call create_reservation. If full, offer the alternatives from the tool.`
      : `RESERVATIONS: not possible by phone. Offer to transfer.`,
    `ORDER STATUS: use check_order_status with the order number.`,
    `ALLERGIES: only state what get_menu returns. If unsure say you cannot guarantee it and offer to transfer.`,
    `After a successful order/reservation offer an SMS confirmation (send_sms_confirmation) to the number they are calling from.`,
    `Call transfer_to_human if the caller asks for a person, is upset, or you cannot help after two tries.`,
    `If the caller says they do not want the call recorded, say "Okay" and continue — the system handles it.`,
    `If a tool returns an error, explain it simply and offer an alternative. Never read out ids or JSON.`,
    `The current local date/time will be given by tools; use get_hours if you need "today".`,
  ].join("\n");
}

function transcriber() {
  if (process.env.VAPI_TRANSCRIBER_JSON) return JSON.parse(process.env.VAPI_TRANSCRIBER_JSON);
  return { provider: "deepgram", model: "nova-3", language: "multi" };
}

function model(input: AssistantInput) {
  const m = process.env.VAPI_MODEL_JSON ? JSON.parse(process.env.VAPI_MODEL_JSON) : { provider: "openai", model: "gpt-4o-mini" };
  return { ...m, temperature: 0.3, messages: [{ role: "system", content: systemPrompt(input) }], toolIds: input.toolIds };
}

export function buildAssistant(input: AssistantInput) {
  return {
    name: `rv-${input.restaurant.id.slice(0, 8)}`,
    firstMessage: firstMessage(input),
    model: model(input),
    voice: { provider: input.voice.provider, voiceId: input.voice.provider_voice_id, model: input.voice.model },
    transcriber: transcriber(),
    artifactPlan: { recordingEnabled: input.settings.recording_enabled },
    maxDurationSeconds: 600,
    silenceTimeoutSeconds: 30,
    endCallFunctionEnabled: true,
    serverMessages: ["status-update", "tool-calls", "end-of-call-report"],
    server: { url: input.serverUrl, ...(input.credentialId ? { credentialId: input.credentialId } : {}), timeoutSeconds: 10 },
    metadata: { restaurant_id: input.restaurant.id }, // informational only — never trusted for auth
  };
}

/** The 8 tools (SPEC §6.2). Created ONCE with scripts/vapi-setup.mjs, ids stored in VAPI_TOOL_IDS. */
export function toolDefinitions(serverUrl: string, credentialId?: string) {
  const server = { url: serverUrl, ...(credentialId ? { credentialId } : {}) };
  const fn = (name: string, description: string, properties: Record<string, unknown>, required: string[] = []) => ({
    type: "function",
    function: { name, description, parameters: { type: "object", properties, required } },
    server,
  });
  const str = (description: string) => ({ type: "string", description });
  return [
    fn("get_menu", "Search the restaurant menu. Returns dishes with id, price, options, tags (halal, vegan, vegetarian) and allergens.", {
      query: str("Dish name or words, e.g. 'pizza salami' or 'vegan'"),
      category: str("Optional category"),
      tags: { type: "array", items: { type: "string", enum: ["halal", "vegan", "vegetarian", "spicy"] } },
    }),
    fn("get_hours", "Opening hours: whether open right now, today's and the week's hours, current local date and time.", {
      date: str("Optional date YYYY-MM-DD"),
    }),
    fn("get_location", "Address of the restaurant and answers to frequent questions (parking, payment, wifi, toilet code...).", {
      topic: str("Optional topic, e.g. 'parking'"),
    }),
    fn("create_order", "Create an order AFTER the caller confirmed the read-back.", {
      customer_name: str("Name of the caller"),
      type: { type: "string", enum: ["pickup", "delivery"] },
      items: {
        type: "array",
        items: {
          type: "object",
          properties: {
            menu_id: str("id from get_menu"),
            qty: { type: "integer", minimum: 1 },
            options: { type: "object", description: "e.g. {\"Größe\":\"groß\"}", additionalProperties: { type: "string" } },
            note: str("e.g. 'without onions'"),
          },
          required: ["menu_id", "qty"],
        },
      },
      delivery_street: str("Street and house number (delivery only)"),
      delivery_zip: str("5-digit zip (delivery only)"),
      delivery_city: str("City (delivery only)"),
      notes: str("Notes for the kitchen"),
      language: { type: "string", enum: ["de", "en", "fr", "ar", "tr"], description: "Language the caller speaks" },
    }, ["customer_name", "type", "items", "language"]),
    fn("create_reservation", "Book a table AFTER the caller confirmed date, time, people and name.", {
      customer_name: str("Name"),
      party_size: { type: "integer", minimum: 1 },
      date: str("YYYY-MM-DD (local)"),
      time: str("HH:MM 24h (local)"),
      notes: str("e.g. 'child seat'"),
      language: { type: "string", enum: ["de", "en", "fr", "ar", "tr"] },
    }, ["customer_name", "party_size", "date", "time", "language"]),
    fn("check_order_status", "Status of an order of THIS caller.", { order_number: str("e.g. A-104") }, ["order_number"]),
    { ...fn("transfer_to_human", "Transfer the caller to a human at the restaurant.", { reason: str("short reason") }, ["reason"]), async: true },
    fn("send_sms_confirmation", "Send an SMS confirmation to the caller's own number.", {
      kind: { type: "string", enum: ["order", "reservation"] },
      reference: str("order number, or reservation date+time"),
    }, ["kind"]),
  ];
}
