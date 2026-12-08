import Link from "next/link";
import { redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Feedback } from "@/components/shared";
import { AuthFrame } from "@/components/auth-frame";
import { configured, demoMode } from "@/lib/supabase/config";
import { currentLanguage } from "@/lib/i18n-server";
import { languageNames, translate } from "@/lib/i18n";
import { languages } from "@/lib/domain";
import { identity } from "@/lib/data/read";
import { type Query, value } from "@/lib/data/shared";
import { setLanguage, signIn } from "@/app/auth/actions";

function GoogleLogo() {
  return <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
    <path fill="#4285f4" d="M21.8 12.2c0-.7-.1-1.5-.2-2.2H12v4.1h5.5a4.7 4.7 0 0 1-2 3.1v2.6h3.3c1.9-1.8 3-4.4 3-7.6Z" />
    <path fill="#34a853" d="M12 22c2.7 0 4.9-.9 6.8-2.2l-3.3-2.6c-.9.5-2.1.8-3.5.8-2.6 0-4.9-1.8-5.7-4.2H2.9v2.7A10 10 0 0 0 12 22Z" />
    <path fill="#fbbc05" d="M6.3 13.8a6 6 0 0 1 0-3.6V7.5H2.9a10 10 0 0 0 0 9l3.4-2.7Z" />
    <path fill="#ea4335" d="M12 6c1.5 0 2.8.5 3.8 1.5l2.8-2.8A10 10 0 0 0 2.9 7.5l3.4 2.7A6 6 0 0 1 12 6Z" />
  </svg>;
}
export default async function LoginPage({ searchParams }: { searchParams: Promise<Query> }) {
  if (configured && await identity()) redirect("/dashboard");
  const language = await currentLanguage();
  const t = translate(language);
  const error = value(await searchParams, "error");
  return <AuthFrame language={language}>
    <div className="auth-intro"><h1>{t("loginTitle")}</h1><p>{t("loginHint")}</p></div>
    <div className="login-actions">
      {error && <Feedback error>{t(error === "config" ? "unconfigured" : "loginError")}</Feedback>}
      <form action={signIn}><Button variant="outline" size="lg" className="w-full google-button" type="submit" disabled={!configured}><GoogleLogo />{t("google")}</Button></form>
      {!configured && !demoMode && !error && <p className="muted">{t("unconfigured")}</p>}
      {demoMode && <Button asChild size="lg"><Link href="/dashboard">{t("localDemo")}</Link></Button>}
    </div>
    <div className="language-buttons" role="group" aria-label={t("language")}>
      {languages.map(key => <form action={setLanguage} key={key}>
        <input type="hidden" name="language" value={key} />
        <Button type="submit" variant="ghost" size="sm" lang={key} aria-pressed={key === language}>
          {languageNames[key]}
        </Button>
      </form>)}
    </div>
  </AuthFrame>;
}
