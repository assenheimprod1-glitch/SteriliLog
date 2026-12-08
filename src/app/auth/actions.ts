"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { locale } from "@/lib/i18n";
import { configured, demoMode } from "@/lib/supabase/config";
import { serverSupabase } from "@/lib/supabase/server";

export async function setLanguage(form: FormData) {
  (await cookies()).set("sterililog-language", locale(form.get("language")), { sameSite: "lax", path: "/", maxAge: 31536000 });
}

export async function signIn() {
  if (demoMode) redirect("/dashboard");
  if (!configured) redirect("/login?error=config");
  const app = new URL(process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000");
  const db = await serverSupabase();
  const { data, error } = await db.auth.signInWithOAuth({
    provider: "google", options: { redirectTo: new URL("/auth/callback", app).href, scopes: "openid email profile" },
  });
  if (error || !data.url) redirect("/login?error=oauth");
  redirect(data.url);
}

export async function signOut() {
  const jar = await cookies();
  if (configured) await (await serverSupabase()).auth.signOut({ scope: "local" });
  jar.delete("sterililog-demo");
  redirect("/login");
}
