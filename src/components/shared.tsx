import Image from "next/image";
import Link from "next/link";
import { Activity, ArrowLeft, ArrowRight, Check, CircleAlert, Clock3, FileText, FlaskConical, X, ListChecks, CircleMinus } from "lucide-react";
import { displayStatus, type Cycle, type Language } from "@/lib/domain";
import { translate } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

export function Brand({ full = false }: { full?: boolean }) {
  return (
    <div className={cn("brand", full && "brand-full")} dir={full ? "ltr" : undefined}>
      {full
        ? <Image className="brand-symbol" src="/icons/sterililog-logo.webp" alt="" width={230} height={321} unoptimized loading="eager" />
        : <Image className="brand-icon" src="/icons/icon-192.png" alt="" width={42} height={42} unoptimized />}
      <span className="brand-text">
        <span className="brand-name" dir="ltr">Sterili<span>Log</span></span>
        {full && <span className="brand-tagline" dir="rtl" lang="he">יומן בקרה לעיקור</span>}
      </span>
    </div>
  );
}

export function DirectionArrow({ language, size = 17 }: { language: Language; size?: number }) {
  return language === "he" ? <ArrowLeft size={size} /> : <ArrowRight size={size} />;
}

export function PageTitle({ icon, title, description, children }: {
  icon?: React.ReactNode; title: string; description?: string; children?: React.ReactNode;
}) {
  return <header className="page-title">
    <div className="page-title-copy">{icon && <span className="page-icon">{icon}</span>}
      <div><h1>{title}</h1>{description && <p>{description}</p>}</div>
    </div>
    {children && <div className="page-title-actions">{children}</div>}
  </header>;
}

export function BackLink({ href, language }: { href: string; language: Language }) {
  return <Button asChild variant="ghost" size="sm" className="back"><Link href={href}>
    <span className="back-arrow"><DirectionArrow language={language} /></span>{translate(language)("back")}</Link></Button>;
}

export function StatusBadge({ cycle, language }: { cycle: Cycle; language: Language }) {
  const state = displayStatus(cycle);
  const Icon = state === "pass" ? Check : state === "fail" ? X : state === "cancelled" ? CircleMinus : state === "in_progress" ? Activity : Clock3;
  return <span className={cn("status-badge", "status-" + state)}><Icon size={14} />{translate(language)(state)}</span>;
}

export function InstrumentIcon({ name, size = 17 }: { name?: string; size?: number }) {
  return name === "other" ? <ListChecks size={size} /> : <FlaskConical size={size} />;
}

export function Field({ label, children, error, hint }: { label: string; children: React.ReactNode; error?: string; hint?: string }) {
  return <div className="field"><label><span>{label}</span>{children}</label>{hint && <small>{hint}</small>}
    {error && <small className="field-error" role="alert">{error}</small>}</div>;
}

export function Feedback({ error, children }: { error?: boolean; children: React.ReactNode }) {
  return <div className={cn("feedback", error && "feedback-error")} role={error ? "alert" : "status"}>
    {error ? <CircleAlert size={17} /> : <Check size={17} />}<span>{children}</span></div>;
}

export function Empty({ title, hint }: { title: string; hint?: string }) {
  return <div className="empty"><span><FileText size={25} /></span><strong>{title}</strong>{hint && <p>{hint}</p>}</div>;
}
