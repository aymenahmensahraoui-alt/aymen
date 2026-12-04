import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/supabase/server";
import { Logo } from "@/components/logo";
import { buttonVariants, Card, Notice } from "@/components/ui";
import { RestaurantForm } from "@/components/forms/restaurant-form";
import { HoursForm } from "@/components/forms/hours-form";
import { MenuEditor } from "@/components/forms/menu-editor";
import { VoiceForm } from "@/components/forms/voice-form";
import { TestCall } from "@/components/test-call";
import { finishTestStep } from "@/app/dashboard/actions";
import { cn } from "@/lib/utils";

const STEPS = ["Restaurant", "Öffnungszeiten", "Speisekarte", "Stimme", "Testanruf"];

export default async function Onboarding({ searchParams }: { searchParams: Promise<{ step?: string; error?: string }> }) {
  const sp = await searchParams;
  const { sb, user, restaurant } = await getSession();
  if (!user) redirect("/login");
  const maxStep = restaurant ? Math.min(5, restaurant.onboarding_step + 1) : 1;
  const step = Math.min(maxStep, Math.max(1, Number(sp.step) || maxStep));

  const [{ data: settings }, { data: menu }, { data: voices }] = restaurant
    ? await Promise.all([
        sb.from("restaurant_settings").select("*").eq("restaurant_id", restaurant.id).single(),
        sb.from("menus").select("*").eq("restaurant_id", restaurant.id).order("category").order("sort_order"),
        sb.from("voices").select("*").eq("is_active", true).order("created_at"),
      ])
    : [{ data: null }, { data: [] }, { data: [] }];

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <div className="mb-8 flex items-center justify-between"><Logo href="/dashboard" /><Link href="/dashboard" className="text-sm text-zinc-500">Später fortsetzen</Link></div>
      <div className="mb-6 sm:hidden">
        <p className="text-sm font-medium">Schritt {step} von 5: {STEPS[step - 1]}</p>
        <div className="mt-2 h-2 rounded bg-zinc-200"><div className="h-2 rounded bg-emerald-600" style={{ width: `${step * 20}%` }} /></div>
      </div>
      <ol className="mb-8 hidden grid-cols-5 gap-2 sm:grid">
        {STEPS.map((s, i) => {
          const n = i + 1;
          const reachable = n <= maxStep;
          return (
            <li key={s}>
              <Link href={reachable ? `/onboarding?step=${n}` : "#"} aria-disabled={!reachable} className={cn("block rounded-lg border px-3 py-2 text-xs sm:text-sm", n === step ? "border-emerald-600 bg-emerald-50 font-semibold text-emerald-800" : reachable ? "border-zinc-200 bg-white" : "border-zinc-100 bg-zinc-50 text-zinc-400")}>
                <span className="mr-1">{n}.</span>{s}
              </Link>
            </li>
          );
        })}
      </ol>
      {sp.error && <div className="mb-4"><Notice tone="red">{sp.error}</Notice></div>}

      {step === 1 && (
        <Card><h1 className="mb-1 text-xl font-semibold">Ihr Restaurant</h1><p className="mb-5 text-sm text-zinc-500">Diese Angaben nutzt die Assistentin, z. B. wenn jemand nach der Adresse fragt.</p>
          <RestaurantForm r={restaurant} defaultName={user.user_metadata?.restaurant_name} next="/onboarding?step=2" back="/onboarding?step=1" /></Card>
      )}
      {step === 2 && settings && (
        <Card><h1 className="mb-1 text-xl font-semibold">Öffnungszeiten</h1><p className="mb-5 text-sm text-zinc-500">Außerhalb dieser Zeiten nimmt die Assistentin keine Bestellungen an, nennt aber die Zeiten.</p>
          <HoursForm hours={settings.opening_hours} closures={settings.special_closures} next="/onboarding?step=3" /></Card>
      )}
      {step === 3 && (
        <div className="space-y-4">
          <div className="flex items-end justify-between"><div><h1 className="text-xl font-semibold">Speisekarte</h1><p className="text-sm text-zinc-500">Preise kommen nur von hier – die KI erfindet nichts. Sie können später weitere Gerichte ergänzen.</p></div>
            <Link href="/onboarding?step=4" className={buttonVariants()}>{menu?.length ? "Weiter" : "Überspringen"}</Link></div>
          <MenuEditor items={menu ?? []} back="/onboarding?step=3" />
        </div>
      )}
      {step === 4 && settings && (
        <Card><h1 className="mb-1 text-xl font-semibold">Stimme & Sprachen</h1><p className="mb-5 text-sm text-zinc-500">Eine Stimme spricht alle Sprachen. Die Assistentin antwortet immer in der Sprache des Anrufers.</p>
          <VoiceForm s={settings} voices={voices ?? []} next="/onboarding?step=5" /></Card>
      )}
      {step === 5 && settings && (
        <Card className="space-y-5"><div><h1 className="mb-1 text-xl font-semibold">Testanruf</h1><p className="text-sm text-zinc-500">Sprechen Sie mit Ihrer Assistentin direkt im Browser. Testbestellungen erscheinen im Dashboard, aber es werden keine SMS verschickt.</p></div>
          <TestCall assistantId={settings.vapi_assistant_id} />
          <form action={finishTestStep}><button className={buttonVariants()}>Weiter: Tarif wählen</button></form></Card>
      )}
    </div>
  );
}
