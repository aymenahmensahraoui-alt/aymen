import { getSession } from "@/lib/supabase/server";
import { Button, Card, CardTitle, Field, Input, Notice, PageHeader, buttonVariants } from "@/components/ui";
import { deleteMyAccount, signOut } from "./actions";

export default async function Account({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const sp = await searchParams;
  const { user, restaurant } = await getSession();
  return (
    <div className="max-w-2xl space-y-6">
      <PageHeader title="Konto" desc={user!.email} />
      <Card className="flex flex-wrap gap-3">
        <a href="/api/account/export" className={buttonVariants({ variant: "outline" })}>Meine Daten herunterladen (JSON)</a>
        <a href="/reset-password" className={buttonVariants({ variant: "outline" })}>Passwort ändern</a>
        <form action={signOut}><Button variant="ghost">Abmelden</Button></form>
      </Card>
      <Card className="border-red-200">
        <CardTitle className="text-red-700">Konto endgültig löschen</CardTitle>
        <p className="mb-3 text-sm text-zinc-600">Kündigt das Abo sofort, gibt die Telefonnummer frei und löscht alle Anrufe, Bestellungen, Reservierungen, Speisekarte und Aufnahmen. Rechnungen bleiben aus steuerlichen Gründen beim Zahlungsanbieter. Das kann nicht rückgängig gemacht werden.</p>
        {sp.error && <div className="mb-3"><Notice tone="red">{sp.error}</Notice></div>}
        <form action={deleteMyAccount} className="space-y-3">
          <Field label={`Zur Bestätigung den Namen eingeben: „${restaurant?.name ?? ""}“`}><Input name="confirm_name" required autoComplete="off" /></Field>
          <Field label="Aktuelles Passwort"><Input name="password" type="password" required autoComplete="current-password" /></Field>
          <Button variant="destructive">Endgültig löschen</Button>
        </form>
      </Card>
    </div>
  );
}
