import { Timer } from "lucide-react";
import { Card } from "@/components/ui/card";
import { PageTitle } from "@/components/shared";
import type { Language } from "@/lib/domain";
import { translate } from "@/lib/i18n";

export function ContentLoading({ language, page = false }: { language: Language; page?: boolean }) {
  return <div className={page ? "loading-page" : "loading-section"} role="status">
    <span className="sr-only">{translate(language)("loading")}</span>
    {page && <span className="skeleton loading-heading" aria-hidden="true" />}
    <div className="loading-card" aria-hidden="true">
      <span className="skeleton loading-line" />
      <span className="skeleton loading-line" />
    </div>
  </div>;
}

export function CycleLoading({ language, starting = false, device }: { language: Language; starting?: boolean; device?: string }) {
  const t = translate(language);
  return <div className="workflow">
    <PageTitle icon={<Timer size={24} />} title={t("cycle")} />
    <Card className="timer-card">
      <div className="timer-dial" aria-hidden="true">
        <div className="timer-face"><Timer size={26} /><span className="skeleton loading-clock" /></div>
      </div>
      <div className="timer-context" role="status">
        {device && <h2>{device}</h2>}
        <p className="muted">{t(starting ? "startingCycle" : "loading")}</p>
      </div>
    </Card>
  </div>;
}
