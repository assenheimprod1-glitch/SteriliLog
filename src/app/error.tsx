"use client";

import { useSyncExternalStore } from "react";
import { locale, translate } from "@/lib/i18n";
import { Brand } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export default function ErrorPage({ reset }: { reset: () => void }) {
  const language = useSyncExternalStore(() => () => {}, () => locale(document.documentElement.lang), () => "he" as const);
  const t = translate(language);
  return <div className="auth-page"><Card className="auth-card"><Brand /><h1>{t("loadError")}</h1>
    <Button onClick={reset}>{t("apply")}</Button></Card></div>;
}
