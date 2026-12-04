import { getSession } from "@/lib/supabase/server";
import { Card, PageHeader } from "@/components/ui";
import { SettingsTabs } from "@/components/settings-tabs";
import { HoursForm } from "@/components/forms/hours-form";

export default async function HoursPage() {
  const { sb, restaurant } = await getSession();
  const { data: s } = await sb.from("restaurant_settings").select("opening_hours,special_closures").eq("restaurant_id", restaurant!.id).single();
  return (<div><PageHeader title="Einstellungen" /><SettingsTabs /><Card><HoursForm hours={s!.opening_hours} closures={s!.special_closures} /></Card></div>);
}
