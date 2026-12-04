"use server";
import { redirect } from "next/navigation";
import { createClient } from "@supabase/supabase-js";
import { getSession } from "@/lib/supabase/server";
import { deleteAccount } from "@/lib/account/delete";
import { env } from "@/lib/env";

/** Requires: restaurant name typed exactly + current password (re-authentication). */
export async function deleteMyAccount(formData: FormData) {
  const { sb, user, restaurant } = await getSession();
  if (!user) redirect("/login");
  const name = String(formData.get("confirm_name") ?? "").trim();
  if (restaurant && name !== restaurant.name) redirect("/dashboard/account?error=" + encodeURIComponent("Der Name stimmt nicht überein."));
  const check = createClient(env.supabaseUrl(), env.supabaseAnon(), { auth: { persistSession: false } });
  const { error } = await check.auth.signInWithPassword({ email: user.email!, password: String(formData.get("password") ?? "") });
  if (error) redirect("/dashboard/account?error=" + encodeURIComponent("Passwort ist falsch."));
  await deleteAccount(user.id, restaurant?.id ?? null);
  await sb.auth.signOut();
  redirect("/?deleted=1");
}

export async function signOut() {
  const { sb } = await getSession();
  await sb.auth.signOut();
  redirect("/login");
}
