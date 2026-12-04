# SPEC.md — RestaurantVoice AI (اسم مؤقت)

> **الحالة:** Phase 0 · مسودة للمراجعة · 2026-12-04
> **السوق الأول:** ألمانيا 🇩🇪
> **القاعدة:** ما يتبنى والو برا هذا الملف. أي حاجة ناقصة، نسقسو قبل ما نبنيو.

**كيفاش تقرا هذا الملف:**
- **⚠️ VERIFY:** معلومة على API خارجي (Vapi/Twilio/GHL/ElevenLabs/Stripe) لازم نتأكدو منها في التوثيق قبل الكود. كل وحدة مكتوب معاها واش بالضبط نقراو.
- **❓ DECISION:** قرار لازم تاخذو انت. كاين اقتراح افتراضي.
- **الأسعار:** تقديرية لنهاية 2026 ولازم نتأكدو منها قبل أي دفع.

---

## 1. نظرة عامة

### 1.1 المنتج
RestaurantVoice AI هو SaaS للمطاعم. يعطي لكل مطعم موظف صوتي ذكي يرد على التيليفون 24/7، يتكلم 5 لغات ويبدل اللغة وحدو. وزيد يرد على WhatsApp وSMS عبر GoHighLevel.

### 1.2 المشكلة
| المشكلة | الأثر |
|---|---|
| التيليفون يرن في وقت الضغط (Rush hour) وما كانش شكون يرد | طلبات وحجوزات ضايعة |
| المطعم مسكر والزبون يعيط | الزبون يروح عند المنافس |
| حاجز اللغة (تركي، عربي، إنجليزي، فرنسي في ألمانيا) | سوء فهم، طلبات غالطة |
| صاحب المطعم ما يقدرش يوظف واحد للتيليفون برك | تكلفة عالية |

### 1.3 الحل
- وكيل صوتي على رقم ألماني (Twilio) خدمتو:
  - يرد على المكالمات 24/7
  - يتكلم **DE / EN / FR / AR / TR** ويبدل حسب لغة المتصل
- يقدر:
  - ياخذ طلبات (Abholung/Lieferung حسب إعدادات المطعم)
  - يحجز طاولات
  - يجاوب على الأسئلة: الساعات، العنوان، المنيو، حلال/نباتي/حساسية، كود الحمام...
  - يعطي حالة الطلب
  - يحول المكالمة لإنسان
- تأكيد للزبون بـ SMS/WhatsApp، وإشعار للمطعم على WhatsApp (عبر GHL).
- لوحة تحكم فيها: المكالمات، النصوص (transcripts)، الطلبات، الحجوزات، الإحصائيات.
- تسجيل ذاتي في أقل من 5 دقايق.

### 1.4 الميزة التنافسية
1. Multilingual فوري (ألماني ↔ تركي ↔ عربي)، ونادر في السوق الألماني.
2. صوت طبيعي (ElevenLabs) مع latency منخفضة.
3. سعر أقل من المنافسين.
4. Onboarding ذاتي بلا مكالمة sales.

> ⚠️ **لازم نتأكدو قبل التسويق:** "نادر في السوق" و"أرخص" ادعاءات لازم نتحققو منها. قبل Phase 9 نديرو جدول منافسين حقيقي (أسماء + أسعار + لغات). ما نكتبوهمش في الموقع بلا دليل، والسبب قانون المنافسة UWG.

### 1.5 Personas
| Persona | من هو | واش يحتاج | واش يخوفو |
|---|---|---|---|
| **Mehmet، صاحب Döner/Pizzeria** | 40 سنة، يخدم في الكوزينة، يحكي تركي وألماني | ما يضيعش ولا طلب، يشوف الطلبات على WhatsApp | التعقيد، السعر، الروبوت يغلط في الطلب |
| **Anna، صاحبة مطعم صغير (Bistro)** | تخدم بالحجوزات بزاف | الحجوزات تتسجل وحدها، أقل no-shows | الزبائن يكرهو الروبوت |
| **الزبون (المتصل)** | أي واحد يعيط | يطلب/يحجز بسرعة بلغتو | ما يتفهمش، يستنى بزاف |
| **أنت (Admin)** | مؤسس المنصة | تشوف كل المطاعم، الاستهلاك، المشاكل، المداخيل | تكاليف الدقايق تفوت المداخيل، مشاكل قانونية |

### 1.6 KPIs أولية
| KPI | الهدف في أول 3 أشهر |
|---|---|
| وقت التسجيل حتى أول مكالمة تجريبية | < 10 دقايق |
| Latency (الزبون يسكت → الوكيل يبدا يحكي) | < 1.2 ثانية median |
| المكالمات اللي تكملت بلا تحويل لإنسان | > 70% |
| دقة الطلبات (ما تصححهاش المطعم) | > 95% |
| Trial → اشتراك مدفوع | > 25% |
| Churn شهري | < 5% |
| Gross margin لكل مطعم | > 60% |
| التكلفة لكل دقيقة مكالمة | نقيسوها من الأسبوع الأول |

---

## 2. User Flows

### 2.1 تسجيل مطعم جديد → تأكيد الإيميل → Onboarding
1. صاحب المطعم يدخل `/signup`.
2. يعمّر: الاسم، الإيميل، كلمة السر (min 10 حروف)، اسم المطعم، البلد (DE افتراضياً)، وcheckbox إلزامي للـ AGB + Datenschutz + AVV/DPA.
3. Supabase Auth يبعث إيميل تأكيد.
4. يضغط الرابط → يرجع لـ `/onboarding`.
5. Onboarding wizard، 5 خطوات، فيه progress bar، ويقدر يحبس ويرجع:
   1. معلومات المطعم (2.4)
   2. اختيار الصوت (2.2)
   3. مكالمة تجريبية في المتصفح (2.5)، **قبل** شراء الرقم
   4. الاشتراك (2.7)
   5. ربط الرقم (2.3)

**الحالات الاستثنائية:**
- الإيميل مستعمل من قبل → رسالة عامة ("إذا كان عندك حساب، تفقد إيميلك"). ما نكشفوش وجود الحساب.
- الإيميل ما وصلش → زر "إعادة الإرسال" (rate limit: 1 كل 60 ثانية).
- الرابط انتهى → صفحة فيها زر إعادة إرسال.
- خرج في نص الـ onboarding → `restaurants.onboarding_step` يحفظ وين وقف.
- بلد غير DE → نقبلو التسجيل لكن الرقم في V1 ألماني برك (رسالة واضحة).

### 2.2 اختيار الصوت
1. يختار: **امرأة / رجل**.
2. يختار **اللغة الأساسية** (اللي يبدا بيها الوكيل): DE افتراضياً.
3. يشوف 2–3 أصوات لكل جنس، ولكل صوت زر ▶ يسمع عينة.
   - العينات audio محضرة مسبقاً ومخزنة في Supabase Storage.
   - ما نولدوهمش live، باش ما نستهلكوش رصيد ElevenLabs.
4. يختار اسم الوكيل (مثلاً "Lena") وجملة الترحيب (عندها template افتراضي).
5. حفظ في `restaurant_settings`.

**الحالات الاستثنائية:**
- العينة ما تخدمش → fallback نص "العينة غير متوفرة".
- غير الصوت بعد ما تفعّل → نعاودو نحدثو الـ assistant (6.1)، والمكالمات الجارية ما تتأثرش.

**ملاحظة لغوية:** الصوت لازم يكون من موديل multilingual. نفس الصوت يحكي الـ5 لغات، وما نبدلوش الصوت مع اللغة.

> ⚠️ **VERIFY:** جودة نطق العربي والتركي لكل صوت. نقراو ElevenLabs docs → "Models" (Flash v2.5 / Multilingual v2 / الأحدث) → قائمة اللغات المدعومة لكل موديل. وبعدها نسمعو بودنينا قبل ما نختارو الأصوات.

### 2.3 ربط رقم ألماني (Twilio)
**الخيار A (V1): شراء رقم جديد من عندنا**
1. صاحب المطعم يختار المدينة (Vorwahl، مثلاً 030 برلين).
2. نعرضو أرقام متاحة (Twilio AvailablePhoneNumbers API).
3. **⚠️ ألمانيا تطلب Regulatory Bundle:** عنوان في ألمانيا وأحياناً وثائق الشركة. صاحب المطعم يعمر العنوان، ونحن نبعثوه لـ Twilio.
4. Bundle مقبول → نشريو الرقم → نربطوه بـ Vapi (3.4) → status = `active`.
5. Bundle مرفوض/في الانتظار → status = `pending_regulatory`. نبعثو إيميل ونوريو الحالة في اللوحة.

**الخيار B: تحويل المكالمات (Rufumleitung). الأسرع وننصح بيه كـ default**
1. المطعم يخلي رقمو القديم (اللي على Google Maps).
2. نعطيوه رقم Twilio تاعنا، ويدير **تحويل** من رقمو:
   - عند الانشغال / عدم الرد / كل المكالمات
   - عبر إعدادات المشغل (Telekom/Vodafone/O2) أو جهاز Fritz!Box
3. نعطيوه تعليمات حسب المشغل.

**الخيار C (لاحقاً): نقل الرقم (Porting)**، معقد وبطيء (أسابيع). V2.

> ❓ **DECISION 1:** نقترح V1 = A + B (التحويل). C نأجلوه.
>
> ⚠️ **VERIFY:**
> - Twilio docs → "Regulatory Compliance → Germany": شروط local/national/mobile numbers، الوثائق المطلوبة، مدة القبول.
> - هل نقدرو نشريو رقم في trial account؟ (الـ trial عادة يعطي رقم واحد وقيود).

**الحالات الاستثنائية:**
- لا أرقام متاحة في المدينة → نقترحو مدينة قريبة أو رقم national (0800/018x، حسب الشروط).
- الاشتراك ما تفعلش → ما نشريوش الرقم (الرقم يكلف).
- إلغاء الاشتراك → الرقم يبقى 30 يوم، ومن بعد release (ونبعثو إشعار قبل).

### 2.4 معلومات المطعم
فورم فيه:
- **الأساسيات:** الاسم، العنوان، الهاتف البشري للتحويل، الإيميل، رقم WhatsApp للإشعارات.
- **ساعات العمل:**
  - لكل يوم: فترات متعددة (مثلاً 11:30–14:30 و 17:30–22:00)
  - أيام عطل خاصة
  - timezone = Europe/Berlin
- **الخدمات:**
  - Abholung نعم/لا، Lieferung نعم/لا
  - مناطق التوصيل (PLZ list) + حد أدنى + رسوم
  - حجوزات نعم/لا + عدد الطاولات/السعة + مدة الحجز الافتراضية
- **المنيو:**
  - إدخال يدوي: فئات → أطباق → (اسم، وصف، سعر، options/extras، tags: halal/vegan/vegetarian، allergens)
  - V1.1: رفع PDF/صورة → AI يستخرج → المطعم يراجع
- **FAQ:** سؤال/جواب حر (مثلاً parking، WLAN، كود الحمام، الدفع بالكارت).
- **الحساسيات (Allergene):** الوكيل يعطي المعلومة المسجلة برك. إذا ما كانتش → "ما نقدرش نأكد، نحولك للمطعم".

**الحالات الاستثنائية:**
- منيو فارغ → الوكيل يقدر يحجز ويجاوب على الأسئلة، لكن ما ياخذش طلبات (flag `orders_enabled` = false تلقائياً).
- سعر ناقص → ما ينشرش الطبق للوكيل.

> ❓ **DECISION 2:** رفع المنيو بـ PDF/صورة: V1 ولا V1.1؟ نقترح **V1.1**، والإدخال اليدوي في V1.

### 2.5 أول مكالمة تجريبية
1. في الـ onboarding: زر **"جرّب Lena دُرك"** → مكالمة من المتصفح (Vapi Web SDK، ميكروفون).
2. نقترحو سيناريوهات: "اطلب بيتزا"، "احجز طاولة لـ4 السبت"، "تكلم بالتركي".
3. المكالمة التجريبية تتسجل مع `is_test = true`، ما تبعثش SMS حقيقي، وما تحسبش في الاستهلاك المدفوع (لكن نحسبو تكلفتها داخلياً).
4. بعد ما يربط الرقم: زر "عيّطلي" (outbound test call لرقم المالك) ولا يعيط هو بنفسو.

**الحالات الاستثنائية:**
- المتصفح رفض الميكروفون → شرح كيفاش يسمح.
- حد يومي: 10 مكالمات تجريبية / 15 دقيقة لكل مطعم في الـ trial، باش ما يتحرقش الرصيد.

> ⚠️ **VERIFY:** Vapi Web SDK (`@vapi-ai/web`): كيفاش نبداو مكالمة بـ assistantId ولا بـ inline config، وواش public key يكفي، وكيفاش نحميوه.

### 2.6 لوحة التحكم
| الصفحة | المحتوى |
|---|---|
| **Overview** | مكالمات اليوم/الأسبوع، طلبات، حجوزات، دقايق مستهلكة/المتبقية، المكالمات المحولة، اللغات |
| **Calls** | قائمة: الوقت، الرقم (مخفي جزئياً)، المدة، اللغة، النتيجة (طلب/حجز/سؤال/تحويل/مقطوعة) → تفاصيل: transcript + ملخص + تسجيل (إذا مفعّل) |
| **Orders** | جديد → مقبول → جاهز → مسلّم/ملغى. أزرار تغيير الحالة (هذا يخلي `check_order_status` يعطي معلومة صحيحة) |
| **Reservations** | تقويم/قائمة، تأكيد/إلغاء، no-show |
| **Settings** | معلومات المطعم، المنيو، FAQ، الصوت، الرقم، الإشعارات، التسجيل on/off، retention |
| **Billing** | الخطة، الاستهلاك، الفواتير (Stripe Customer Portal) |
| **Account** | تبديل كلمة السر، export بياناتي، حذف الحساب |

- Realtime: الطلبات الجديدة تظهر مباشرة (Supabase Realtime) + صوت تنبيه.
- **الحالات الاستثنائية:** لا بيانات → empty states مع شرح. مكالمة ما تسجلتش (webhook فشل) → job تسوية (4.6).

### 2.7 إدارة الاشتراك (Stripe)
1. اختيار خطة → Stripe Checkout (hosted) مع trial.
2. نجاح → webhook يفعّل `subscriptions.status = trialing/active`.
3. تبديل/إلغاء/الكارت/الفواتير → **Stripe Customer Portal** (ما نبنيوش UI خاص).
4. فشل الدفع → `past_due` → إيميل + بانر + 7 أيام grace → `suspended`. الوكيل يقول "المطعم ما يستقبلش طلبات بالتيليفون دُرك" ويحول للرقم البشري إذا كاين.
5. تجاوز الدقايق → حسب الخطة: overage يتحسب (metered) ولا الوكيل يحول للبشري. ❓ DECISION 5.

### 2.8 إلغاء / حذف الحساب (GDPR Art. 17)
1. **إلغاء الاشتراك:** عبر الـ Portal. الوصول يبقى حتى آخر الفترة المدفوعة. البيانات تبقى 30 يوم ومن بعد تتحذف تلقائياً (مع إيميل قبل 7 أيام).
2. **حذف الحساب فوراً:**
   1. `/account` → "حذف الحساب" → كتابة اسم المطعم للتأكيد → إيميل تأكيد.
   2. Job الحذف:
      - إلغاء Stripe subscription
      - release رقم Twilio
      - حذف Vapi assistant
      - حذف recordings من Storage
      - حذف rows (cascade)
      - حذف/anonymize contact في GHL
      - حذف auth user
   3. `audit_logs` يحتفظ بسطر "restaurant X deleted at T" بلا بيانات شخصية.
   4. **استثناء قانوني:** الفواتير يحتفظ بيها Stripe (§147 AO، 10 سنين). ما نحذفوهاش من Stripe، لكن نفصلوها عن البيانات الأخرى.
3. **حذف بيانات زبون واحد (المتصل):**
   - الزبون يطلب من المطعم، والمطعم هو الـ Controller.
   - المطعم يقدر يقلب برقم التيليفون ويحذف كل مكالماتو وطلباتو.
4. **Export:** زر "تحميل بياناتي" → JSON/CSV zip (Art. 20).

---

## 3. البنية التقنية

### 3.1 Diagram
```
                ┌──────────────────────────────┐
   Browser/PWA  │  Next.js 15 (Vercel)         │
   ───────────▶ │  - UI (dashboard, onboarding)│
                │  - Route Handlers /api/*     │◀──── Stripe webhooks
                │  - Webhook receivers         │◀──── Vapi server messages / tool calls
                └──────┬───────────────┬───────┘◀──── Twilio status callbacks
                       │               │         ◀──── GHL webhooks (inbound WhatsApp)
          supabase-js  │               │ REST (server-side, secret keys)
          (user JWT)   ▼               ▼
        ┌─────────────────────┐   ┌────────────────────────────────────┐
        │ Supabase (EU)       │   │ External                           │
        │ Postgres + RLS      │   │  Vapi ──uses──▶ ElevenLabs (voice) │
        │ Auth / Storage      │   │   │      └────▶ STT (Deepgram/…)   │
        │ Realtime            │   │   │      └────▶ LLM (OpenAI/…)     │
        │ Edge Functions/cron │   │   ▼                                │
        └─────────────────────┘   │  Twilio (DE numbers) ◀── PSTN      │
                                  │  Stripe                            │
                                  │  GoHighLevel (WhatsApp/SMS/CRM)    │
                                  └────────────────────────────────────┘

مكالمة واردة:
Caller → رقم Twilio → Vapi (الرقم مستورد في Vapi) → assistant-request → /api/vapi/server
       → نرجعو config المطعم → المحادثة → tool-calls → /api/vapi/server → Supabase
       → end-of-call-report → Supabase → event → GHL (WhatsApp للمطعم + SMS للزبون)
```

### 3.2 قرار: وين يعيش الـ backend logic؟
- **الاقتراح:** Next.js Route Handlers على Vercel لكل الـ webhooks والـ APIs. Supabase Edge Functions برك للـ cron jobs (retention، تسوية).
- **علاش:** codebase واحد، TypeScript واحد، deploy واحد، ساهل للمراجعة.
- **البدائل:**
  - (1) كلش في Edge Functions: Deno، deploy منفصل.
  - (2) n8n: no-code، ساهل للـ GHL، لكن logic مفرّق وصعيب يتختبر.
- **المخاطر:**
  - Vercel Hobby (free) **ممنوع للاستعمال التجاري**. عند أول زبون يدفع لازم Vercel Pro (~20$/شهر).
  - Timeout للـ functions: tool-calls لازم تجاوب في أقل من ~1 ثانية على أي حال.
  - Region: نخليو Vercel functions في `fra1` (Frankfurt) قريبة من Supabase EU باش تنقص الـ latency.

### 3.3 الخدمات
| الخدمة | الدور | التكلفة المتوقعة | البديل | المخاطر |
|---|---|---|---|---|
| **Vercel** | Hosting Next.js + API | Free للتطوير، Pro ~20$/شهر للتجاري | Netlify، Cloudflare، VPS | Hobby ممنوع تجارياً |
| **Supabase** | DB, Auth, Storage, Realtime, cron | Free (المشروع يتوقف بعد أسبوع بلا نشاط)، Pro ~25$/شهر | Neon + Clerk، Firebase | لازم region EU (Frankfurt) |
| **Vapi** | Orchestration للمكالمة (STT→LLM→TTS)، tools، webhooks | رسوم المنصة ~0.05$/دقيقة + مزودين (STT/LLM/TTS) ≈ **0.10–0.25$/دقيقة الكل** | Retell AI، Bland، بناء ذاتي (LiveKit/Pipecat) | Vendor lock-in، سعر/دقيقة، data residency (US؟) |
| **ElevenLabs** | الصوت | Free tier صغير. عبر Vapi يقدر يتحسب على Vapi ولا على API key تاعنا (VERIFY) | Cartesia، Azure TTS، OpenAI TTS | تكلفة، جودة AR/TR |
| **Twilio** | أرقام DE + PSTN | رقم local DE ≈ 1–3$/شهر + دقايق inbound ≈ 0.01$ (VERIFY) | Telnyx، Vonage، sipgate (ألماني) | Regulatory bundle، الـ trial محدود |
| **Stripe** | اشتراكات | 1.5% + 0.25€ (كارت EU) + Billing ~0.7% | Paddle (MoR، يتكفل بالضرائب) | VAT/OSS نتكفلو بيه حنا |
| **GoHighLevel** | WhatsApp, SMS, workflows, CRM | 497$/شهر (عندك) + WhatsApp conversation fees + رسوم SMS | Twilio WhatsApp API مباشرة | API v2 + rate limits؛ WhatsApp Business verification |
| **LLM** (عبر Vapi) | المخ | من ضمن تكلفة Vapi ولا API key تاعنا | GPT-4o-mini / Claude Haiku / Gemini Flash | Latency vs ذكاء |
| **STT** (عبر Vapi) | تحويل الصوت لنص | من ضمن Vapi | Deepgram / Gladia / Azure | دعم AR + TR + auto language detect |

### 3.4 Vapi ↔ Twilio
1. نشريو الرقم من Twilio (2.3).
2. نستوردوه في Vapi:
   - `POST /phone-number` مع `provider: "twilio"`، الرقم، `twilioAccountSid`، `twilioAuthToken`
   - Vapi يضبط voice webhook تاع الرقم في Twilio وحدو
3. نخليو `assistantId` فارغ في الرقم ونعطيو `server.url` → في كل مكالمة Vapi يبعث `assistant-request` ونحن نرجعو config المطعم ديناميكياً.
   - البديل: assistant ثابت لكل مطعم (6.1).
4. التحويل لإنسان: tool `transferCall` تاع Vapi لرقم المطعم البشري.

> ⚠️ **VERIFY (Vapi docs):**
> - "Phone Numbers → Import Twilio": الحقول بالضبط
> - "Server URL → assistant-request": الـ timeout المسموح (مذكور تقريباً 7.5 ثانية) وشكل الرد `{ assistant: {...} }` أو `{ assistantId }`
> - "Call Forwarding / transferCall"
> - هل نستعملو **Subaccounts / Twilio subaccount لكل مطعم**؟ أحسن للعزل والفوترة لكن أعقد. V1: account واحد.

### 3.5 Vapi ↔ Supabase
- Vapi ما يحكيش مع Supabase مباشرة. كلش يعدّي على `/api/vapi/server` (Next.js) اللي:
  1. يتحقق من السر (header)
  2. يحدد المطعم (من `call.phoneNumberId` أو `assistant.metadata.restaurant_id`)
  3. ينفذ بـ Supabase **service role** (server-side برك) مع فلتر `restaurant_id` صريح في كل query
- الأحداث:
  - `assistant-request`
  - `tool-calls`
  - `status-update` (ringing/in-progress/ended)
  - `transcript` (اختياري، live)
  - `end-of-call-report` (transcript كامل + summary + recording URL + cost + endedReason)

### 3.6 Supabase/Vapi → GHL
1. بعد ما يتخلق طلب/حجز → نكتبو row في `outbox_events` (نفس transaction).
2. Worker (Edge Function cron كل دقيقة، ولا مباشرة بعد الـ tool call مع retry) يبعث لـ GHL:
   - **الخيار A:** GHL API v2 مباشرة (upsert contact → send message).
   - **الخيار B:** Inbound Webhook trigger في GHL Workflow → الـ workflow يبعث WhatsApp/SMS.
     - أسهل للتعديل بلا كود، لكن logic يولي في GHL.
3. **الاقتراح:** B للإشعارات (المرونة)، و A للـ contact upsert.

> ⚠️ **VERIFY (GHL docs):**
> - API v2 "Contacts → Upsert"، "Conversations → Send Message" (type WhatsApp/SMS)
> - "Workflows → Inbound Webhook trigger" (واش premium/مدفوع؟)
> - Rate limits
> - Private Integration token vs OAuth
> - WhatsApp: يلزم template messages خارج 24h window

**Multi-tenant في GHL:** ❓ DECISION 3
- **(a)** Location واحدة تاعنا للكل: أبسط. لكن WhatsApp يخرج من رقمنا.
- **(b)** Sub-account لكل مطعم (SaaS mode): كل مطعم عندو WhatsApp تاعو. أقوى لكن أعقد وتكلفة.
- **الاقتراح:** (a) في V1.

---

## 4. Database Schema (Supabase / Postgres)

**قواعد عامة:**
- كل الجداول في schema `public`.
- `id uuid primary key default gen_random_uuid()`
- `created_at timestamptz default now()`, `updated_at timestamptz` (trigger)
- كل جدول tenant فيه `restaurant_id uuid not null references restaurants(id) on delete cascade` + index.
- Supabase region: **eu-central-1 (Frankfurt)**.
- Encryption at rest (AES-256) + TLS افتراضياً في Supabase.
- الحقول الحساسة الزايدة ما نخزنوهاش.
- أرقام المتصلين نخزنوها (ضرورية للطلب/SMS) ونحذفوها حسب retention.

### 4.1 الجداول

#### `users` (profile مربوط بـ `auth.users`)
| col | type | notes |
|---|---|---|
| id | uuid PK | = auth.users.id (FK, on delete cascade) |
| full_name | text | |
| role | text | `owner` \| `admin` (default owner) |
| locale | text | `de` default |
| created_at / updated_at | timestamptz | |

#### `restaurants`
| col | type | notes |
|---|---|---|
| id | uuid PK | |
| owner_id | uuid FK → users.id | index |
| name | text not null | |
| slug | text unique | |
| address_street, address_zip, address_city | text | |
| country | text | default `DE` |
| timezone | text | default `Europe/Berlin` |
| contact_email | text | |
| human_phone | text | E.164، للتحويل |
| whatsapp_notify_phone | text | E.164 |
| status | text | `onboarding` \| `active` \| `suspended` \| `deleting` |
| onboarding_step | int | 0..5 |
| ghl_contact_id | text | المطعم كـ contact في GHL |
| created_at / updated_at | | |

V1: مطعم واحد = owner واحد. (multi-user/staff = V2، يحتاج جدول `restaurant_members`، ❓ نسقسيك وقتها.)

#### `restaurant_settings` (1:1)
| col | type | notes |
|---|---|---|
| restaurant_id | uuid PK FK | |
| agent_name | text | "Lena" |
| voice_id | uuid FK → voices.id | |
| primary_language | text | `de` |
| enabled_languages | text[] | `{de,en,fr,ar,tr}` |
| greeting_template | text | |
| opening_hours | jsonb | `{mon:[["11:30","14:30"],["17:30","22:00"]],...}` |
| special_closures | jsonb | `[{date, note}]` |
| orders_enabled | bool | |
| pickup_enabled / delivery_enabled | bool | |
| delivery_zips | text[] | |
| delivery_min_order_cents / delivery_fee_cents | int | |
| reservations_enabled | bool | |
| reservation_capacity_per_slot | int | |
| reservation_duration_min | int | default 90 |
| recording_enabled | bool | **default false** (GDPR، 6.5) |
| transcript_retention_days | int | default 90 |
| recording_retention_days | int | default 30 |
| vapi_assistant_id | text | إذا استعملنا assistant ثابت |
| updated_at | | |

#### `voices` (catalog عام، مش tenant)
| col | type | notes |
|---|---|---|
| id | uuid PK | |
| provider | text | `elevenlabs` |
| provider_voice_id | text | |
| display_name | text | |
| gender | text | `female` \| `male` |
| model | text | مثلاً `eleven_flash_v2_5` (VERIFY) |
| supported_languages | text[] | |
| sample_urls | jsonb | `{de: "...", tr: "..."}` |
| is_active | bool | |

#### `phone_numbers`
| col | type | notes |
|---|---|---|
| id | uuid PK | |
| restaurant_id | uuid FK | index |
| e164 | text unique | |
| type | text | `purchased` \| `forwarding_target` \| `ported` |
| twilio_sid | text | |
| twilio_bundle_sid | text | |
| vapi_phone_number_id | text | unique، **منو نعرفو المطعم في المكالمة** |
| status | text | `pending_regulatory` \| `active` \| `released` \| `failed` |
| monthly_cost_cents | int | |
| released_at | timestamptz | |

#### `calls`
| col | type | notes |
|---|---|---|
| id | uuid PK | |
| restaurant_id | uuid FK | index (restaurant_id, started_at desc) |
| vapi_call_id | text unique | idempotency |
| phone_number_id | uuid FK | |
| caller_phone | text | E.164، nullable (anonymous) |
| direction | text | `inbound` \| `outbound` \| `web` |
| is_test | bool | |
| status | text | `ringing` \| `in_progress` \| `ended` |
| started_at / ended_at | timestamptz | |
| duration_sec | int | |
| detected_languages | text[] | |
| outcome | text | `order` \| `reservation` \| `info` \| `transfer` \| `abandoned` \| `failed` |
| ended_reason | text | من Vapi |
| summary | text | |
| recording_path | text | Storage path (إذا مفعّل) |
| cost_cents | int | من Vapi report |
| created_at | | |

#### `call_transcripts`
| col | type | notes |
|---|---|---|
| id | uuid PK | |
| call_id | uuid FK unique | |
| restaurant_id | uuid FK | (مكرر عمداً للـ RLS بلا join) |
| messages | jsonb | `[{role, text, t}]` |
| delete_after | timestamptz | retention |

#### `menus` (فئات + أطباق في جدول واحد؟ لا، نفصلو)
- ❓ حسب القائمة تاعك عندنا `menus` برك.
- الاقتراح: `menus` = طبق واحد لكل row مع `category` text. بسيط لـ V1.
- إذا تحب فئات مستقلة + options → نزيدو `menu_categories` و `menu_item_options`. ❓ DECISION 4 (default: جدول واحد + `options jsonb`).

| col | type | notes |
|---|---|---|
| id | uuid PK | |
| restaurant_id | uuid FK | index |
| category | text | |
| name | text | |
| description | text | |
| price_cents | int not null | |
| options | jsonb | `[{name:"Größe", choices:[{name:"groß", price_delta_cents:200}]}]` |
| tags | text[] | `halal`, `vegan`, `vegetarian`, `spicy` |
| allergens | text[] | codes حسب LMIV (A–N) |
| is_available | bool | (sold out اليوم) |
| sort_order | int | |
| name_i18n | jsonb | اختياري، ترجمات |

#### `faqs`
| col | type | notes |
|---|---|---|
| id | uuid PK | |
| restaurant_id | uuid FK | |
| question | text | |
| answer | text | |
| is_sensitive | bool | مثلاً كود الحمام: نقولوه لكن ما يظهرش في logs العامة |
| sort_order | int | |

#### `orders`
| col | type | notes |
|---|---|---|
| id | uuid PK | |
| restaurant_id | uuid FK | index (restaurant_id, created_at desc) |
| order_number | text | قصير للنطق (مثلاً `A-417`)، unique per restaurant per day |
| call_id | uuid FK nullable | |
| channel | text | `phone` \| `whatsapp` \| `web` |
| customer_name | text | |
| customer_phone | text | E.164 |
| type | text | `pickup` \| `delivery` |
| delivery_address | jsonb | nullable |
| items | jsonb | snapshot: `[{menu_id, name, qty, options, unit_price_cents}]` |
| subtotal_cents / delivery_fee_cents / total_cents | int | **محسوبين في السيرفر، مش من الـ LLM** |
| notes | text | |
| pickup_eta | timestamptz | |
| status | text | `new` \| `accepted` \| `ready` \| `completed` \| `cancelled` |
| status_updated_at | timestamptz | |
| delete_after | timestamptz | |

#### `reservations`
| col | type | notes |
|---|---|---|
| id | uuid PK | |
| restaurant_id | uuid FK | index (restaurant_id, starts_at) |
| call_id | uuid FK nullable | |
| customer_name / customer_phone | text | |
| party_size | int | check > 0 |
| starts_at / ends_at | timestamptz | |
| notes | text | |
| status | text | `confirmed` \| `cancelled` \| `no_show` \| `seated` |
| delete_after | timestamptz | |

#### `subscriptions`
| col | type | notes |
|---|---|---|
| id | uuid PK | |
| restaurant_id | uuid FK unique | |
| stripe_customer_id | text unique | |
| stripe_subscription_id | text unique | |
| plan | text | `starter` \| `pro` \| `business` |
| status | text | Stripe status: `trialing` \| `active` \| `past_due` \| `canceled` \| `unpaid` \| `incomplete` |
| trial_ends_at / current_period_end | timestamptz | |
| cancel_at_period_end | bool | |
| included_minutes | int | |
| used_minutes_period | numeric | نحدثوه من calls |

#### `audit_logs`
| col | type | notes |
|---|---|---|
| id | bigint identity PK | |
| restaurant_id | uuid nullable | (بلا FK cascade، يبقى بعد الحذف) |
| actor | text | `user:<id>` \| `system` \| `vapi` \| `stripe` |
| action | text | `settings.updated`, `account.deleted`, `data.exported`... |
| meta | jsonb | **بلا بيانات شخصية** |
| created_at | | |

**جداول إضافية تقنية (ما كانوش في قائمتك):** ❓ نحتاجو موافقتك
- `outbox_events` (id, restaurant_id, type, payload, status, attempts, next_attempt_at): ضروري للـ retry مع GHL.
- `webhook_events` (provider, event_id unique, received_at): idempotency لـ Stripe/Vapi.

### 4.2 RLS Policies
- **مبدأ:** RLS **enabled** على كل جدول. الـ browser يستعمل anon key + user JWT. الـ webhooks تستعمل service role (يتجاوز RLS)، وعلاه كل query في السيرفر لازم فيه فلتر `restaurant_id` صريح + tests.

```sql
-- helper: هل المستخدم مالك هذا المطعم؟
create function public.owns_restaurant(rid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from restaurants where id = rid and owner_id = auth.uid())
$$;

create function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from users where id = auth.uid() and role = 'admin')
$$;
```

| جدول | SELECT | INSERT | UPDATE | DELETE |
|---|---|---|---|---|
| users | `id = auth.uid()` or admin | trigger برك | `id = auth.uid()` (ما يبدلش `role`، column privilege) | ✗ (عبر job الحذف) |
| restaurants | `owner_id = auth.uid()` or admin | `owner_id = auth.uid()` | owner (ما يبدلش `status`) | ✗ |
| restaurant_settings, menus, faqs | `owns_restaurant(restaurant_id)` | owner | owner | owner (menus/faqs) |
| voices | `is_active` لأي authenticated | admin | admin | admin |
| phone_numbers | owner | ✗ (server) | ✗ | ✗ |
| calls, call_transcripts | owner | ✗ (server) | ✗ | owner (حذف زبون، GDPR) |
| orders, reservations | owner | ✗ (server)؛ manual entry = V2 | owner (status, notes برك) | owner |
| subscriptions | owner | ✗ (Stripe webhook) | ✗ | ✗ |
| audit_logs | admin | ✗ (server) | ✗ | ✗ |
| outbox_events, webhook_events | ✗ | ✗ | ✗ | ✗ |

### 4.3 Triggers / Functions
1. `handle_new_user()` على `auth.users` insert → يخلق row في `users`.
2. `set_updated_at()` لكل جدول فيه `updated_at`.
3. `create_restaurant_defaults()` بعد insert على `restaurants` → `restaurant_settings` بالقيم الافتراضية.
4. `set_delete_after()` على calls/transcripts/orders/reservations → يحسب من retention settings.
5. `next_order_number(restaurant_id)` → رقم قصير متسلسل يومياً (advisory lock).
6. `orders` status change → `status_updated_at` + insert في `outbox_events` (إشعار الزبون "طلبك جاهز"، إذا مفعّل).
7. `calls` insert/update ended → تحديث `subscriptions.used_minutes_period`.
8. Realtime publication على `orders`, `reservations`, `calls`.

### 4.4 Storage
- Bucket `recordings` (private)، المسار `restaurant_id/call_id.mp3`. Policy: owner يقرا عبر signed URL (5 دقايق).
- Bucket `voice-samples` (public read).
- Bucket `exports` (private، تتحذف بعد 24h).

### 4.5 Indexes إضافية
- `phone_numbers(vapi_phone_number_id)`
- `orders(restaurant_id, order_number)`
- `orders(restaurant_id, customer_phone)`
- `reservations(restaurant_id, starts_at)`
- `calls(restaurant_id, caller_phone)`
- `*(delete_after)` للـ retention job

### 4.6 Cron jobs (Supabase pg_cron / Edge Functions)
| Job | التكرار | الدور |
|---|---|---|
| `retention_purge` | يومياً 03:00 | حذف rows/recordings اللي فات `delete_after` |
| `outbox_dispatch` | كل دقيقة | بعث الأحداث لـ GHL مع retry/backoff |
| `reconcile_calls` | كل ساعة | جلب calls من Vapi API اللي ما وصلش الـ report تاعها |
| `trial_reminders` | يومياً | إيميل قبل نهاية الـ trial |
| `usage_alerts` | كل ساعة | 80%/100% من الدقايق |

---

## 5. API Endpoints (Next.js Route Handlers)

**Conventions:**
- Validation بـ **zod**.
- الأخطاء: `{ error: { code, message } }`.
- Auth: Supabase session cookie (`@supabase/ssr`).
- Webhooks: تحقق من التوقيع/السر **قبل** أي parsing.

### 5.1 Frontend / App APIs
أغلب القراءة والكتابة البسيطة تمشي مباشرة بـ supabase-js + RLS (بلا endpoint). الـ endpoints برك للعمليات اللي تحتاج أسرار ولا خدمات خارجية:

| Method | Path | Auth | Input | Output | Errors |
|---|---|---|---|---|---|
| POST | `/api/onboarding/complete-step` | user | `{ step }` | `{ ok }` | 400, 403 |
| POST | `/api/voice/apply` | owner | `{ voice_id, agent_name, primary_language, greeting }` | `{ ok }` (يحدث Vapi assistant إذا ثابت) | 400, 404, 502 vapi |
| POST | `/api/test-call/token` | owner | – | `{ assistantId \| assistantConfig, publicKey }` | 429 limit, 402 no plan |
| GET | `/api/numbers/available` | owner | `?areaCode=030` | `[{ e164, locality }]` | 502 twilio |
| POST | `/api/numbers/purchase` | owner + active/trialing sub | `{ e164, address{...} }` | `{ phone_number_id, status }` | 402, 409 already has, 422 regulatory |
| POST | `/api/numbers/forwarding` | owner | `{ operator }` | `{ target_e164, instructions }` | 400 |
| POST | `/api/numbers/release` | owner | `{ phone_number_id }` | `{ ok }` | 404 |
| POST | `/api/billing/checkout` | owner | `{ plan }` | `{ url }` | 400, 409 has sub |
| POST | `/api/billing/portal` | owner | – | `{ url }` | 404 no customer |
| POST | `/api/account/export` | owner | – | `{ job_id }` → إيميل برابط | 429 |
| POST | `/api/account/delete` | owner | `{ confirm_name }` | `{ ok }` (يبعث إيميل تأكيد) | 400 mismatch |
| GET | `/api/account/delete/confirm` | token | `?token=` | redirect | 410 expired |
| DELETE | `/api/customers/by-phone` | owner | `{ phone }` | `{ deleted_counts }` | 400 |
| GET | `/api/stats` | owner | `?from&to` | `{ calls, orders, reservations, minutes, languages, outcomes }` | 400 |

### 5.2 Admin APIs (Phase 7)
| Method | Path | Auth | Output |
|---|---|---|---|
| GET | `/api/admin/restaurants` | admin | قائمة + status + plan + usage |
| GET | `/api/admin/costs` | admin | تكلفة Vapi/Twilio vs revenue لكل مطعم |
| POST | `/api/admin/restaurants/:id/suspend` | admin | `{ ok }` |

### 5.3 Webhooks
| Method | Path | Auth/Verify | Handles |
|---|---|---|---|
| POST | `/api/vapi/server` | header secret (VERIFY: `x-vapi-secret` أو credential) | `assistant-request`, `tool-calls`, `status-update`, `end-of-call-report`, `transfer-destination-request` (اختياري) |
| POST | `/api/webhooks/stripe` | `Stripe-Signature` (`constructEvent`, raw body) | 8.3 |
| POST | `/api/webhooks/twilio/status` | `X-Twilio-Signature` | تحديثات الـ bundle / الرقم (VERIFY: واش bundle status عندو callback) |
| POST | `/api/webhooks/ghl` | shared secret في header/URL (VERIFY: GHL webhook signing) | رسائل WhatsApp واردة (V1.1)، delivery status |

**Idempotency:** كل webhook → `webhook_events(provider, event_id)` unique. إذا مكرر → 200 بلا معالجة.

---

## 6. تكامل Vapi

### 6.1 Assistant ديناميكي لكل مطعم
**خيارين:**
- **(A) Transient via `assistant-request`:** في كل مكالمة نبنيو الـ config من DB.
  - ✅ دايماً محدث (المنيو، الساعات)، وما فيه حتى sync.
  - ❌ زيادة ~100–300ms في بداية المكالمة، ولازم الـ endpoint يجاوب سريع (cache).
- **(B) Assistant محفوظ في Vapi لكل مطعم:** نحدثوه (`PATCH /assistant/:id`) كل ما تتبدل الإعدادات.
  - ✅ بداية أسرع.
  - ❌ sync ممكن يفشل.
- **الاقتراح:**
  - **(B) للصوت/الـ prompt الثابت**، مع المنيو والساعات يجيبهم الوكيل عبر tools (`get_menu`, `get_hours`)، وهكذا دايماً live.
  - **(A) كـ fallback** إذا ما كانش assistant.

**Prompt template (مختصر، القيم بين `{{ }}`):**
```
You are {{agent_name}}, the phone assistant of "{{restaurant_name}}" in {{city}}.
Disclosure (first sentence, in {{primary_language}}): you are an AI assistant{{#recording}} and the call is recorded for quality; caller can say "no recording"{{/recording}}.
Always answer in the caller's language (de, en, fr, ar, tr). If the caller switches, switch.
Be brief: 1–2 sentences per turn. Natural, friendly, no lists.
Never invent menu items, prices, allergens, or opening hours — use tools.
Prices and totals come ONLY from tool results.
Before create_order / create_reservation: read back the full summary and get an explicit "yes".
If you cannot help, or the caller asks for a human, or is angry: transfer_to_human.
Today: {{date}}, now: {{time}} ({{timezone}}).
```

**Config:**
- `voice`: `{ provider: "11labs", voiceId, model }`
- `transcriber`: multilingual (6.4)
- `model`: سريع (gpt-4o-mini / claude-haiku / ما يتوفر، نقيسو latency)
- `firstMessage`
- `endCallPhrases`
- `maxDurationSeconds`: 600
- `silenceTimeoutSeconds`
- `metadata: { restaurant_id }`
- `server.url`

> ⚠️ **VERIFY:** أسماء الحقول بالضبط في "Create Assistant" API (voice/transcriber/model/server/metadata) والقيم المدعومة لـ `provider`.

### 6.2 Tools
كل tool = function tool مع `server.url = /api/vapi/server`. السيرفر يحدد المطعم من الـ call وليس من arguments تاع الـ LLM. ما نثقوش في الـ LLM للـ restaurant_id ولا الأسعار.

| Tool | Arguments | يرجع | ملاحظات |
|---|---|---|---|
| `get_menu` | `{ query?: string, category?: string, tags?: string[] }` | أطباق مختصرة (اسم، سعر، tags، allergens) max 15 | بحث fuzzy، ما نرجعوش المنيو كامل (latency/tokens) |
| `get_hours` | `{ date?: string }` | مفتوح/مسكر دُرك + ساعات اليوم/الأسبوع | يحسب بـ timezone |
| `get_location` | `{}` | العنوان + وصف قصير + parking (من FAQ) | |
| `create_order` | `{ customer_name, customer_phone?, type, delivery_address?, items:[{menu_id, qty, options?}], notes? }` | `{ order_number, total, eta }` أو `{ error }` | السيرفر يحسب الأسعار؛ يرفض items غير متاحة، مسكر، PLZ برا المنطقة، تحت الحد الأدنى |
| `create_reservation` | `{ customer_name, customer_phone?, party_size, datetime, notes? }` | `{ confirmed, starts_at }` أو `{ alternatives:[...] }` | يتحقق من الساعات + السعة |
| `check_order_status` | `{ order_number?, phone? }` | status + eta | يلزم الرقم من نفس caller_phone ولا order_number + الاسم (ما نكشفوش طلبات ناس آخرين) |
| `transfer_to_human` | `{ reason }` | → Vapi `transferCall` إلى `human_phone` | إذا ما كانش human_phone أو مسكر → يسجل رسالة (callback request) |
| `send_sms_confirmation` | `{ kind: "order"\|"reservation", ref }` | `{ sent }` | يعدّي على GHL؛ فقط لرقم المتصل نفسو |

- **`customer_phone`:** افتراضياً = caller ID. الوكيل يأكد ("نبعثلك SMS على الرقم اللي تعيط منو؟").
- **Timeout:** كل tool لازم يجاوب في < 800ms (p95). نستعملو indexes + cache للمنيو.

> ⚠️ **VERIFY (Vapi "Tools"):**
> - شكل request (`message.toolCallList[]` / `toolCalls`) وشكل response (`{ results:[{ toolCallId, result }] }`)
> - هل `transferCall` يتعرف كـ tool منفصل ولا destination ديناميكي عبر `transfer-destination-request`

### 6.3 Server messages (webhooks)
| Event (اسم Vapi، VERIFY) | واش نعملو |
|---|---|
| `assistant-request` | نرجعو assistant config (fallback A) أو `assistantId` |
| `status-update` (in-progress) | upsert `calls` (status, started_at, caller_phone) |
| `tool-calls` | ننفذو ونرجعو النتائج |
| `transcript` (partial/final) | V1: ما نخزنوش live (نقص الـ load). Live view = V2 |
| `end-of-call-report` | `calls`: ended_at, duration, cost, ended_reason, summary, outcome؛ `call_transcripts`: messages؛ recording → نقلو لـ Storage تاعنا (إذا مفعّل) ونحذفوه من Vapi (VERIFY واش ممكن) |
| `hang` / errors | log + alert |

> ملاحظة: الأسماء اللي ذكرتها انت (`call.started`, `call.ended`, `transcript`, `tool.calls`) هي مفاهيم. الأسماء الحقيقية في Vapi مختلفة شوية (فوق). نتأكدو منها في Phase 3.

### 6.4 تبديل اللغة ديناميكياً
- **المقاربة الافتراضية (V1):**
  1. **STT multilingual** مع auto-detect (مثلاً Deepgram Nova-3 `language: "multi"`).
     - ⚠️ VERIFY: واش `multi` يغطي **العربي والتركي**؟ إذا لا → بدائل: Gladia، Azure، Google، Speechmatics، ونقيسو latency لكل واحد.
  2. **LLM** يجاوب بلغة المتصل (instruction في الـ prompt).
  3. **TTS** موديل ElevenLabs multilingual: نفس الصوت يحكي كل اللغات.
     - ⚠️ VERIFY: `language` param ولا auto-detect من النص.
- **البديل (إذا فشل الأول):** Vapi **Squads**، assistant لكل لغة + handoff. أدق لكن أعقد وفيه pause صغيرة.
- **العربي:** المتصلين في ألمانيا يحكيو لهجات (شامي، مغربي، عراقي...). الوكيل يجاوب بـ **فصحى مبسطة**. نقيسو الفهم في الاختبارات (9.4). خطر حقيقي: STT يضعف مع اللهجات.

### 6.5 التسجيلات + GDPR
- **Default: `recording_enabled = false`.** نخزنو transcript برك. أقل خطر.
- **إذا المطعم فعّلها:**
  - جملة إلزامية في البداية: "Dieses Gespräch wird zur Qualitätssicherung aufgezeichnet. Sagen Sie 'ohne Aufnahme', wenn Sie das nicht möchten."
  - إذا رفض → tool داخلي يوقف التسجيل للمكالمة (⚠️ VERIFY: واش Vapi يسمح بتعطيل recording أثناء المكالمة؟ إذا لا → نحذفو التسجيل بعد المكالمة ونعلمو `consent=false`).
  - ⚠️ **قانونياً:** تسجيل مكالمة بلا موافقة في ألمانيا ممكن يكون جريمة (§201 StGB). علاه الإشعار + opt-out ضروريين، ونسقسيو محامي.
- **AI disclosure:** دايماً في أول جملة ("Ich bin die digitale Assistentin von ..."). EU AI Act Art. 50 (من 2 أوت 2026).
- **التخزين:** recordings في Supabase Storage EU، private، retention 30 يوم default.
- **Vapi نفسو يخزن بيانات المكالمة.** ⚠️ VERIFY: Vapi DPA، region، واش نقدرو نعطلو storage عندهم (HIPAA/no-storage mode) ولا نحذفو عبر API.

---

## 7. تكامل GoHighLevel

**المبدأ:** GHL = قناة رسائل + CRM + workflows. **ماشي** source of truth. الـ source of truth = Supabase.

### 7.1 WhatsApp للمطعم (طلب/حجز جديد)
1. `create_order` ينجح → `outbox_events{type:"order.created"}`.
2. Dispatcher → GHL Inbound Webhook (workflow "New Order") مع payload: `{ restaurant_name, whatsapp_notify_phone, order_number, items_text, total, type, eta, customer_name }`.
3. Workflow:
   - upsert contact (المطعم)
   - Send WhatsApp للمطعم: "🆕 Bestellung A-417 · 2× Döner · 17,00 € · Abholung 19:30 · Ali"
4. **⚠️ WhatsApp Business rules:** رسالة لرقم ما بعثلناش في آخر 24h = لازم **template approved** من Meta.
   - الإشعارات للمطعم = template "order_notification" لازم نسجلوه ونستناو الموافقة.
   - البديل: إشعار push في PWA + SMS.

### 7.2 SMS للزبون
- بعد التأكيد (أو `send_sms_confirmation`): SMS من رقم GHL (LC Phone / Twilio مربوط بـ GHL).
  - "Danke Ali! Bestellung A-417 bei Pizzeria Roma: 17,00 €, abholbereit ~19:30."
- **لغة الـ SMS = لغة المكالمة** (من `detected_languages`).
- **⚠️ ألمانيا:**
  - Alphanumeric sender ID ممكن.
  - SMS transactional ما يحتاجش opt-in تسويقي.
  - **أي رسالة تسويقية/تقييم = يلزم موافقة صريحة** (UWG §7). الوكيل يسقسي: "تحب نبعثلك عروض؟"، ونسجلو `marketing_consent` (❓ حقل جديد في orders/reservations، يلزم موافقتك).

### 7.3 Workflows
| Workflow | Trigger | الفعل | ملاحظة |
|---|---|---|---|
| New Order → WhatsApp المطعم | inbound webhook | WhatsApp template | |
| Order confirmation → SMS زبون | inbound webhook | SMS | transactional |
| Order ready → SMS زبون | `order.status=ready` | SMS | اختياري لكل مطعم |
| Reservation reminder | 3h قبل `starts_at` | SMS | transactional، ينقص no-shows |
| Review request | 2h بعد completed | SMS برابط Google review | **برك إذا `marketing_consent`**، V1.1 |
| Missed call / transfer failed | `call.outcome=transfer` و ما ردش | WhatsApp للمطعم "عاود عيّط لـ +49..." | |

### 7.4 Webhooks بين Supabase و GHL
- **Supabase → GHL:** عبر `outbox_events` + dispatcher (retry exponential: 1m, 5m, 30m, 2h؛ بعد 5 محاولات → `failed` + alert admin).
- **GHL → Supabase (V1.1):** رسائل WhatsApp واردة من الزبائن → `/api/webhooks/ghl` → (V2) AI يجاوب على WhatsApp بنفس الـ tools.
  - ❓ واش WhatsApp AI agent يدخل في V1؟ نقترح **V2**. في V1 WhatsApp = إشعارات برك.

> ⚠️ **VERIFY:**
> - GHL API v2 base URL، auth headers (`Authorization: Bearer`, `Version` header)
> - Inbound Webhook trigger وشكل الـ payload mapping
> - WhatsApp setup في GHL (Meta Business verification)
> - تكلفة WhatsApp conversations في GHL

---

## 8. تكامل Stripe

### 8.1 الخطط (اقتراح، ❓ DECISION 5)
التكلفة التقديرية علينا: ~0.15–0.30€/دقيقة (Vapi+STT+LLM+TTS+Twilio). مطعم متوسط: 300–600 دقيقة/شهر.

| خطة | السعر/شهر (netto) | دقايق مشمولة | الميزات | Overage |
|---|---|---|---|---|
| **Starter** | 79 € | 300 | صوت، طلبات، حجوزات، SMS، 2 لغات | 0.35 €/دقيقة |
| **Pro** | 149 € | 800 | كل اللغات الخمسة، WhatsApp إشعارات، تسجيل، إحصائيات | 0.30 €/دقيقة |
| **Business** | 279 € | 2000 | عدة أرقام/فروع (V2)، أولوية دعم | 0.25 €/دقيقة |

- Gross margin عند الاستعمال الكامل: Starter ≈ 79 − (300×0.25) − 3 ≈ **+1 €** ← ضعيف! لازم نقيسو التكلفة الحقيقية في Phase 3 قبل ما نثبتو الأسعار.
- البديل: Starter بـ 200 دقيقة، أو overage أعلى.
- **صراحة:** "أرخص من المنافسين" + "صوت premium" + "5 لغات" مع Vapi+ElevenLabs = margins ضيقة. الحل في المستقبل: STT/TTS أرخص أو self-host (V3).

### 8.2 Checkout flow
1. `/api/billing/checkout` → `stripe.checkout.sessions.create({ mode: "subscription", customer (create/reuse), line_items:[price_plan, price_overage_metered], subscription_data:{ trial_period_days, metadata:{restaurant_id} }, payment_method_collection: "always", automatic_tax: {enabled:true}, tax_id_collection: {enabled:true}, success_url, cancel_url })`
2. الكارت مطلوب حتى في الـ trial.
3. Overage = metered price. نبعثو usage لـ Stripe (⚠️ VERIFY: Stripe "Billing Meters" API الجديد، `meter_events`).
4. **VAT:** Stripe Tax أو حساب يدوي.
   - ⚠️ شركتك Lalmanie LTD في UK ← البيع B2B لمطاعم ألمانية = **reverse charge** (يلزم USt-IdNr تاع المطعم).
   - لازم استشارة محاسب قبل الإطلاق.

### 8.3 Webhooks
| Event | الفعل |
|---|---|
| `checkout.session.completed` | ربط `stripe_customer_id` + `subscription_id` بالمطعم |
| `customer.subscription.created` | insert `subscriptions` (status, trial_ends_at, plan من price) |
| `customer.subscription.updated` | تحديث plan/status/cancel_at_period_end/current_period_end |
| `customer.subscription.deleted` | status=canceled → جدولة release الرقم بعد 30 يوم |
| `customer.subscription.trial_will_end` | إيميل تذكير (3 أيام قبل) |
| `invoice.paid` | reset `used_minutes_period`، status active |
| `invoice.payment_failed` | status past_due → إيميل + بانر + grace 7 أيام |

- الـ status الحقيقي دايماً من Stripe، وما نثقوش في الـ frontend.
- الوكيل يخدم إذا `status in (trialing, active)` أو `past_due` داخل الـ grace.

### 8.4 Trial
❓ **DECISION 6:** نقترح **7 أيام مع كارت**.
- 24 ساعة (فكرتك القديمة) قصيرة بزاف. المطعم يحتاج يربط الرقم (والـ Regulatory Bundle ياخذ أيام)، ويشوف عطلة نهاية الأسبوع.
- الـ trial فيه حد: 100 دقيقة (باش ما نخسروش).
- البديل: 14 يوم بلا كارت → conversion أضعف، abuse أكثر.

---

## 9. خطة الاختبار

### 9.1 حسب الطبقة
| الطبقة | النوع | الأداة | واش نختبرو |
|---|---|---|---|
| Utils/business logic | Unit | Vitest | حساب السعر، الساعات (فترات، منتصف الليل، DST)، order_number، PLZ |
| Zod schemas | Unit | Vitest | inputs غالطة → errors واضحة |
| RLS | Integration | Vitest + Supabase local (CLI) + 2 users | مطعم A ما يقدرش يقرا/يكتب بيانات B (**أهم test**) |
| Webhooks | Integration | Vitest + fixtures JSON (payloads حقيقية من sandbox) | التوقيع، idempotency، كل event |
| Tools | Integration | Vitest | `create_order` يرفض طبق غير متاح، مسكر، برا المنطقة |
| UI | E2E | Playwright | signup → onboarding → dashboard |
| Voice | Manual + scripted | Vapi web call + أرقام حقيقية | 9.4 |

### 9.2 End-to-End الكامل (manual checklist، Phase 9)
1. تسجيل مطعم جديد → تأكيد إيميل.
2. منيو + ساعات + صوت.
3. Web test call: طلب بالألماني → يظهر في Orders realtime.
4. Checkout (Stripe test card `4242 4242 4242 4242`) → status trialing.
5. رقم Twilio (trial) → مكالمة من تيليفون حقيقي:
   - حجز بالتركي
   - تحويل للعربي في نص المكالمة
6. SMS تأكيد وصل (لرقم verified في Twilio trial / GHL).
7. WhatsApp وصل للمطعم.
8. تغيير order status لـ ready → المتصل يعاود يعيط → `check_order_status` صحيح.
9. فشل دفع (test card `4000 0000 0000 0341`) → past_due → بانر.
10. حذف الحساب → كل شي تحذف (نتأكدو في Supabase/Twilio/Vapi/GHL).

### 9.3 Sandbox
| خدمة | Mode | قيود |
|---|---|---|
| Stripe | Test mode + Stripe CLI (`stripe listen --forward-to`) | – |
| Twilio | Trial | ⚠️ VERIFY: رقم واحد، يعيط/يبعث SMS لأرقام verified برك، رسالة trial في البداية |
| Vapi | Free credits | ⚠️ VERIFY: كم دقيقة مجانية |
| ElevenLabs | Free | حروف محدودة/شهر |
| Supabase | Local (Docker CLI) للتطوير + project free للـ staging | |
| GHL | Sub-account "Sandbox" منفصل عن الحقيقي | ما نبعثوش لزبائن حقيقيين |

### 9.4 Multilingual + latency
- **مجموعة اختبار ثابتة:** 10 سيناريوهات × 5 لغات = 50 مكالمة.
  - كل سيناريو فيه نص مكتوب: طلب بسيط، طلب بخيارات، حجز، سؤال حساسية، تبديل لغة في النص، اسم صعيب، رقم تيليفون، ضجيج.
- **نقيسو:**
  - **Latency:** من Vapi call analysis/logs (⚠️ VERIFY واش يعطي turn latency) + تسجيل يدوي: p50 / p95.
  - **WER تقريبي:** نقارنو transcript بالنص المكتوب.
  - **Task success:** الطلب تسجل صحيح؟ نعم/لا.
  - **Naturalness:** تقييم 1–5 من شخصين يحكيو اللغة (تركي + عربي ضروري).
- **Gate للإطلاق:** p50 < 1.2s، success > 90% في DE/TR/AR.
- نجربو 2–3 توليفات (STT × LLM × TTS) ونختارو بالأرقام، مش بالإحساس.

---

## 10. خطة التنفيذ

الأوقات = أيام عمل تقديرية (أنا نكتب الكود + انت تراجع وتختبر). التكلفة = اللي يتدفع في المرحلة.

| Phase | Deliverables | الاختبارات | الوقت | التكلفة |
|---|---|---|---|---|
| **0 SPEC** | هذا الملف + موافقتك على DECISIONs | مراجعة | 1–2 | 0 |
| **1 Foundation** | Next.js 15 + TS + Tailwind + shadcn، Supabase (local + cloud EU)، migrations للجداول الأساسية + RLS، Auth (signup/login/confirm/reset)، deploy Vercel، README + .env.example | RLS tests، E2E signup | 3–4 | 0 (free tiers) |
| **2 Restaurant dashboard** | Onboarding wizard، معلومات المطعم، الساعات، المنيو، FAQ، اختيار الصوت مع عينات، صفحات Calls/Orders/Reservations (فارغة) | Unit (ساعات/أسعار)، E2E | 5–7 | 0 (عينات صوت: free ElevenLabs) |
| **3 Vapi** | `/api/vapi/server`، كل الـ tools، assistant لكل مطعم، web test call، end-of-call-report → DB، realtime dashboard، **قياس التكلفة/دقيقة الحقيقية** | Integration fixtures، 50 مكالمة 9.4 | 6–8 | Vapi free credits، بعدها ~10–30 $ للاختبار (**نسقسيك قبل**) |
| **4 Twilio** | شراء رقم + bundle flow، import في Vapi، تحويل المكالمات (تعليمات)، transfer to human | مكالمة حقيقية | 3–4 | Trial؛ رقم DE حقيقي يلزم upgrade (~20 $ رصيد) (**نسقسيك**) |
| **5 GHL** | outbox + dispatcher، workflows (WhatsApp/SMS)، templates WhatsApp | إشعار حقيقي على sandbox | 3–5 | رسوم SMS/WhatsApp صغيرة |
| **6 Stripe** | Products/Prices، checkout، portal، webhooks، gating الوكيل، metered usage، trial | Stripe CLI + test cards | 3–4 | 0 (test mode) |
| **7 Admin** | قائمة المطاعم، الاستهلاك، تكلفة vs revenue، suspend، retention/delete jobs كاملة | Unit + manual | 3–4 | 0 |
| **8 PWA + Capacitor** | manifest + service worker + push، بعدين Capacitor iOS/Android | Lighthouse PWA، أجهزة حقيقية | 4–6 | Apple 99 $/سنة + Google 25 $ (**نسقسيك**) |
| **9 Demo + launch** | مطعم demo كامل، E2E 9.2، AGB/Datenschutz/AVV (محامي)، Impressum، monitoring (Sentry free)، Vercel Pro + Supabase Pro | Checklist 9.2 | 4–6 | ~45–50 $/شهر + محامي |

**المجموع:** تقريباً **35–50 يوم عمل** حتى demo جاهز لمطاعم حقيقية. ممكن يطول حسب الـ Regulatory Bundle تاع Twilio وموافقة WhatsApp templates (أسابيع، مش بيدينا).

**ملاحظة ترتيب:** نقترحو نبدلو 4 و 5؟ لا، الترتيب تاعك منطقي. لكن **Phase 6 (Stripe) قبل ما نشريو رقم حقيقي** في Phase 4، لأن الرقم يكلف. في التطوير نستعملو رقم الـ trial برك.

---

## 11. التكلفة الكاملة

### 11.1 شهرياً
| خدمة | Free tier | عند الإطلاق (1–10 مطاعم) | عند 100 مطعم | بديل أرخص |
|---|---|---|---|---|
| Vercel | Hobby (غير تجاري) | Pro 20 $ | Pro 20 $ + usage | Cloudflare Pages، VPS |
| Supabase | Free (2 projects، pause) | Pro 25 $ | Pro 25 $ + compute (~50–100 $) | Postgres على VPS (خدمة أكثر) |
| Vapi + STT + LLM + TTS | credits أولية | ~0.10–0.25 $/دقيقة → 10 مطاعم × 400 د = 4000 د ≈ **400–1000 $** | 40k د ≈ **4k–10k $** (يغطيها revenue ~15k €) | Retell، self-host Pipecat/LiveKit (V3) |
| ElevenLabs | 10k chars | Starter/Creator 5–22 $ (إذا API key تاعنا) | Scale plan | Cartesia، Azure |
| Twilio أرقام | trial | 10 × ~2 $ = 20 $ + inbound ~0.01 $/د | 100 × 2 $ = 200 $ | Telnyx، sipgate |
| GHL | – | 497 $ (موجود) | 497 $ | Twilio WhatsApp مباشرة |
| SMS/WhatsApp | – | ~0.08 €/SMS DE، WhatsApp utility ~0.03–0.1 € | حسب الحجم | |
| Stripe | – | 1.5% + 0.25 € + 0.7% Billing (+ Tax 0.5%) | نفس | Paddle (أغلى لكن MoR) |
| Sentry | free | free | Team 26 $ | |
| Domain + Email | – | ~2–8 €/شهر | | |

> **Unit economics (مطعم Pro):** revenue 149 € − دقايق (500 × ~0.2 €) 100 € − رقم 2 € − SMS 5 € − Stripe 4 € ≈ **+38 € margin (~25%)**. هذا أقل من الهدف 60%. القرار الحقيقي على الأسعار بعد قياس Phase 3.

### 11.2 تكاليف الإطلاق الأولى
| بند | التكلفة |
|---|---|
| Apple Developer | 99 $/سنة |
| Google Play | 25 $ مرة وحدة |
| Domain (.de / .com) | ~10–20 €/سنة |
| محامي (AGB, Datenschutz, AVV, AI Act, §201 StGB) | ~800–2500 € (تقدير، يتفاوت بزاف) |
| محاسب (VAT/reverse charge UK→DE) | ~200–500 € |
| رصيد اختبار Vapi/Twilio | ~50–100 $ |
| Markenrecherche (فحص الاسم قبل ما نثبتوه) | ~0–300 € |

---

## 12. المخاطر + خطة التخفيف

### 12.1 تقنية
| خطر | احتمال | أثر | تخفيف |
|---|---|---|---|
| Latency عالية (> 1.5s) تخلي الوكيل "روبوت" | متوسط | عالي | Vercel/Supabase في Frankfurt، LLM سريع، tools < 800ms، cache للمنيو، قياس 9.4 كـ gate |
| STT ضعيف في العربي (لهجات) والتركي | عالي | عالي | اختبار مبكر Phase 3، بدائل STT، تأكيد قراءة الطلب، تحويل لإنسان عند الشك |
| الـ LLM يخترع أسعار/أطباق | متوسط | عالي | الأسعار من السيرفر برك، read-back إلزامي، tool يرفض menu_id غير موجود |
| Vapi/ElevenLabs downtime | منخفض–متوسط | عالي | fallback: Twilio يحول للرقم البشري إذا Vapi ما ردش (⚠️ VERIFY: fallback URL في Twilio/Vapi)، status page monitoring |
| Vendor lock-in (Vapi) | متوسط | متوسط | الـ business logic كامل عندنا (tools = HTTP endpoints عاديين)، prompt عندنا، نقدرو نبدلو لـ Retell/Pipecat بتغيير adapter |
| Webhook ضايع → مكالمة/طلب ما تسجلش | متوسط | عالي | idempotency، reconcile job كل ساعة، الطلب يتسجل في `create_order` (مش في end-of-call) |
| Cross-tenant data leak | منخفض | خطير جداً | RLS + tests إلزامية، service role برك في server مع فلتر صريح، code review لكل query |
| تكلفة دقايق تفوت الـ revenue (abuse، مكالمات spam طويلة) | متوسط | عالي | maxDuration 10 دقايق، silence timeout، حدود trial، alerts 80%، spam detection بسيط (نفس الرقم 20 مرة) |

### 12.2 قانونية
| خطر | تخفيف |
|---|---|
| **GDPR:** نحن Processor، المطعم Controller | AVV/DPA مع كل مطعم (checkbox + PDF)، قائمة sub-processors (Vapi, ElevenLabs, Twilio, OpenAI/LLM, GHL, Stripe, Vercel, Supabase)، SCCs/DPF للأمريكان، retention افتراضي قصير، حذف/export |
| **§201 StGB (تسجيل المكالمات)** | recording off by default، إشعار + opt-out، استشارة محامي |
| **EU AI Act Art. 50 (من 02.08.2026)** | إعلان "أنا مساعد ذكاء اصطناعي" في أول جملة دايماً، ما يتعطلش |
| **UWG §7 (رسائل تسويقية)** | SMS/WhatsApp transactional برك، التسويق بموافقة صريحة مسجلة |
| **LMIV (معلومات الحساسية)** | الوكيل يقول اللي مسجل برك + disclaimer + تحويل للمطعم |
| **Impressum/AGB/Datenschutz** | محامي ألماني قبل Phase 9 |
| **VAT (شركة UK تبيع لـ DE)** | محاسب، reverse charge B2B، Stripe Tax |
| **WhatsApp Business Policy** | templates معتمدة، opt-in |
| **Telekom regulation (أرقام DE)** | Twilio Regulatory Bundle بعنوان حقيقي |

> ⚠️ أنا ماشي محامي. هذا تحليل أولي باش نبنيو صح من البداية. المراجعة القانونية الحقيقية إلزامية قبل أول زبون يدفع.

### 12.3 تجارية
| خطر | تخفيف |
|---|---|
| منافسة (حلول صوت AI للمطاعم كاينة في DE/EU) | نركزو على الـ niche: مطاعم تركية/عربية/متعددة اللغات (Döner، Pizzeria، Shisha-Bars...). جدول منافسين حقيقي قبل التسويق |
| المطاعم ما تثقش في الروبوت | تجربة مجانية + web demo في 2 دقايق + تحويل لإنسان دايماً متاح + أول 10 مطاعم setup معاهم شخصياً |
| Margin ضعيف | قياس التكلفة في Phase 3 قبل تثبيت الأسعار، overage، تحسين stack لاحقاً |
| Churn بعد الـ trial | KPI "طلبات أنقذناها" ظاهر في الـ dashboard (القيمة بالأورو) |
| الاعتماد على GHL (497 $/شهر ثابت) | مبرر مع > 5 مطاعم. إذا ما نجحش، WhatsApp/SMS مباشرة بـ Twilio |

---

## 13. القرارات المفتوحة (ملخص)
| # | السؤال | الاقتراح الافتراضي |
|---|---|---|
| 1 | ربط الرقم في V1 | شراء رقم + تحويل المكالمات. Porting = V2 |
| 2 | رفع المنيو PDF/صورة بالـ AI | V1.1 |
| 3 | GHL: location واحدة ولا sub-account لكل مطعم | location واحدة في V1 |
| 4 | المنيو: جدول واحد + options jsonb ولا جداول منفصلة | جدول واحد |
| 5 | الأسعار + overage | 79/149/279 € (مؤقت حتى نقيسو التكلفة) |
| 6 | الـ Trial | 7 أيام + كارت + حد 100 دقيقة |
| 7 | جداول تقنية إضافية: `outbox_events`, `webhook_events` + حقل `marketing_consent` | نعم |
| 8 | WhatsApp AI agent (يجاوب الزبائن) | V2 |
| 9 | Delivery في V1 ولا Abholung برك | الاثنين، بإعداد لكل مطعم |

## 14. Out of scope (V1)
- الدفع أونلاين من الزبون (الطلب يتخلص في المطعم)
- ربط مع POS/Lieferando/Wolt
- عدة فروع/عدة مستخدمين لكل مطعم
- outbound calls تسويقية (ممنوعة بلا موافقة على أي حال)
- WhatsApp AI conversations
- Live call monitoring
- لغات أخرى غير الخمسة

---

## 15. Entscheidungen (getroffen am 2026-12-04, Auftrag: „baue es so, wie du es für gut hältst“)
| # | Entscheidung |
|---|---|
| 1 | V1 = Rufumleitung (empfohlen) **oder** neue Nummer. Nummer wird vom Restaurant beantragt, der Admin legt das Regulatory Bundle in Twilio an und klickt „Kaufen & verbinden“. Porting = V2. |
| 2 | Menü-Import per PDF/Foto = V1.1. |
| 3 | Eine GHL-Location; ein Workflow mit „Inbound Webhook“, Verzweigung nach `event`. |
| 4 | Menü = eine Tabelle + `options jsonb`; Eingabe als Text „Größe: klein, groß +2,00“. |
| 5 | **Preise:** Starter 89 € (250 Min., 2 Sprachen, 0,39 €/Min. danach) · Pro 179 € (700 Min., 5 Sprachen, 0,35 €) · Business 349 € (1.800 Min., 0,29 €). Netto. Höher als der erste Vorschlag, weil die Marge bei 79 € fast null war. Nach Messung in Phase 3 neu prüfen. |
| 6 | **Test:** 7 Tage, Karte Pflicht, max. 60 Minuten, nur ein Test pro Restaurant. |
| 7 | `outbox_events`, `webhook_events`, `marketing_consent` (orders/reservations) eingebaut. Zusätzlich: `phone_numbers.request` (Antrag vor Kauf, `e164` darf leer sein), `calls.usage_reported` (Minuten an Stripe Meter), `restaurant_settings.data_retention_days` und `pickup_lead_minutes`. |
| 8 | WhatsApp-KI-Gespräche = V2. |
| 9 | Abholung + Lieferung, pro Restaurant einstellbar. |
| 10 | Kontolöschung mit Name + Passwort statt E-Mail-Link (kein eigener Mailversand im Stack). |
| 11 | Transfer zu einem Menschen über die dokumentierte Vapi-`controlUrl` (Function-Tool, async). |
| 12 | Vapi zeichnet standardmäßig auf (`artifactPlan.recordingEnabled` default true) → wir setzen es immer explizit; Standard bei uns: aus. |
| 13 | Spracherkennung: Deepgram nova-3 `multi` (laut Vapi-Doku empfohlen). ⚠️ Ob Arabisch/Türkisch abgedeckt sind, ist in Phase 3 zu messen; Alternative Gladia/Google per `VAPI_TRANSCRIBER_JSON` ohne Code-Änderung. |
