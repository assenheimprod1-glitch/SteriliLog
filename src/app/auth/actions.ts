"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { googleAuthOrigin } from "@/lib/auth-origin";
import { locale } from "@/lib/i18n";
import { configured, demoMode } from "@/lib/supabase/config";
import { serverSupabase } from "@/lib/supabase/server";

export async function setLanguage(form: FormData) {
  (await cookies()).set("sterililog-language", locale(form.get("language")), { sameSite: "lax", path: "/", maxAge: 31536000 });
}

export async function signIn() {
  if (demoMode) redirect("/dashboard");
  if (!configured) redirect("/login?error=config");
  const requestOrigin = (await headers()).get("origin");
  const app = googleAuthOrigin(requestOrigin);
  if (!app) redirect("/login?error=config");
  // Start PKCE on the selected host so the verifier is available on return.
  if (requestOrigin && requestOrigin !== app) redirect(new URL("/login", app).href);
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
