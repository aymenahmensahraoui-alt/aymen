import { getSession } from "@/lib/supabase/server";
import { Card, CardTitle, Notice, PageHeader } from "@/components/ui";
import { SettingsTabs } from "@/components/settings-tabs";
import { RestaurantForm } from "@/components/forms/restaurant-form";
import { ServicesForm } from "@/components/forms/services-form";

export default async function Settings({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const sp = await searchParams;
  const { sb, restaurant } = await getSession();
  const { data: s } = await sb.from("restaurant_settings").select("*").eq("restaurant_id", restaurant!.id).single();
  return (
    <div>
      <PageHeader title="Einstellungen" />
      <SettingsTabs />
      {sp.error && <div className="mb-4"><Notice tone="red">{sp.error}</Notice></div>}
      <div className="grid gap-6 xl:grid-cols-2">
        <Card><CardTitle>Restaurant</CardTitle><RestaurantForm r={restaurant} back="/dashboard/settings?x=1" /></Card>
        <Card><CardTitle>Bestellungen & Reservierungen</CardTitle><ServicesForm s={s!} /></Card>
      </div>
    </div>
  );
}
