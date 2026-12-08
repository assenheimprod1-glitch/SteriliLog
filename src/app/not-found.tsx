import Link from "next/link";
import { currentLanguage } from "@/lib/i18n-server";
import { translate } from "@/lib/i18n";
import { Brand } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export default async function NotFound() {
  const t = translate(await currentLanguage());
  return <div className="auth-page"><Card className="auth-card"><Brand /><h1>{t("notFound")}</h1>
    <Button asChild><Link href="/dashboard">{t("home")}</Link></Button></Card></div>;
}
