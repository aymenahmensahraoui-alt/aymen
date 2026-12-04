import { getSession } from "@/lib/supabase/server";
import { Card, CardTitle, PageHeader } from "@/components/ui";
import { SettingsTabs } from "@/components/settings-tabs";
import { VoiceForm } from "@/components/forms/voice-form";
import { TestCall } from "@/components/test-call";

export default async function VoicePage() {
  const { sb, restaurant } = await getSession();
  const [{ data: s }, { data: voices }] = await Promise.all([
    sb.from("restaurant_settings").select("*").eq("restaurant_id", restaurant!.id).single(),
    sb.from("voices").select("*").eq("is_active", true).order("created_at"),
  ]);
  return (
    <div><PageHeader title="Einstellungen" /><SettingsTabs />
      <div className="grid gap-6 xl:grid-cols-[1fr_420px]">
        <Card><VoiceForm s={s!} voices={voices ?? []} /></Card>
        <Card className="h-fit"><CardTitle>Testanruf</CardTitle><TestCall assistantId={s!.vapi_assistant_id} /></Card>
      </div>
    </div>
  );
}
