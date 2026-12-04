import { getSession } from "@/lib/supabase/server";
import { PageHeader, Notice } from "@/components/ui";
import { MenuEditor } from "@/components/forms/menu-editor";

export default async function MenuPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const sp = await searchParams;
  const { sb, restaurant } = await getSession();
  const { data } = await sb.from("menus").select("*").eq("restaurant_id", restaurant!.id).order("category").order("sort_order").order("name");
  return (
    <div>
      <PageHeader title="Speisekarte" desc="Die Assistentin nennt nur Gerichte und Preise von hier. „Heute aus“ = ausverkauft, wird nicht angeboten." />
      {sp.error && <div className="mb-4"><Notice tone="red">{sp.error}</Notice></div>}
      <MenuEditor items={data ?? []} back="/dashboard/menu" />
    </div>
  );
}
