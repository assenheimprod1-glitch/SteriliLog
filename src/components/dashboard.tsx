import Link from "next/link";
import Image from "next/image";
import { Suspense } from "react";
import { ArrowDownToLine, Building2, CalendarDays, CircleCheck, CircleX, ClipboardList, Clock3, History, Plus, Timer, Layers3, Cpu } from "lucide-react";
import { formatDate, selectedSterilizer, canOperate, type Language, type Workspace, type Cycle } from "@/lib/domain";
import type { Counts } from "@/lib/data/shared";
import { translate } from "@/lib/i18n";
import { Button } from "./ui/button";
import { Card } from "./ui/card";
import { DirectionArrow } from "./shared";
import { CycleList } from "./history";
import { ContentLoading } from "./loading";

async function DashboardSummary({ summary, language }: { summary: Promise<Counts>; language: Language }) {
  const stats = await summary;
  const t = translate(language);
  const cards = [
    { key: "total", label: "total", icon: Layers3, tone: "teal" },
    { key: "completed", label: "completed", icon: ClipboardList, tone: "blue" },
    { key: "pass", label: "pass", icon: CircleCheck, tone: "green" },
    { key: "fail", label: "fail", icon: CircleX, tone: "red" },
    { key: "pending", label: "pending", icon: Clock3, tone: "amber" },
  ] as const;
  return <div className="stats">{cards.map(({ key, label, icon: Icon, tone }) =>
    <Card className={"stat stat-" + key} key={key}>
      <div className="stat-header">
        <span className={"stat-icon tone-" + tone}><Icon size={18} strokeWidth={1.85} aria-hidden="true" /></span>
        <h3>{t(label)}</h3>
      </div>
      <strong>{stats[key]}</strong>
    </Card>)}</div>;
}

async function DashboardRecent({ recent, language, zone }: { recent: Promise<{ cycles: Cycle[] }>; language: Language; zone: string }) {
  return <CycleList cycles={(await recent).cycles} language={language} zone={zone} compact />;
}

export function Dashboard({ ws, summary, recent, language, now }: {
  ws: Pick<Workspace, "profile" | "business" | "role" | "sterilizers" | "active">;
  summary: Promise<Counts>; recent: Promise<{ cycles: Cycle[] }>; language: Language; now: string;
}) {
  const t = translate(language);
  const device = selectedSterilizer(ws);
  const active = ws.active.find(c => c.sterilizer_id === device?.id) ?? ws.active[0];
  const zone = ws.business.timezone;
  const link = active ? "/cycles/" + active.id + "/active" : "/cycles/new";
  return <div className="dashboard">
    <div className="dashboard-heading">
      <div>
        <div className="business-label"><Building2 size={15} aria-hidden="true" />{ws.business.name}</div>
        <h1>{t("greeting", { name: ws.profile.full_name.split(" ")[0] || ws.business.name })}</h1>
      </div>
      <div className="date-pill"><CalendarDays size={17} />{formatDate(now, language, zone, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</div>
    </div>
    <div className="dashboard-primary">
      <section className="hero">
        <div className="hero-art" aria-hidden="true">
          <Image src="/images/autoclave-studio.webp" alt="" fill unoptimized loading="eager" sizes="(max-width: 760px) 65vw, 420px" />
        </div>
        <div className="hero-copy">
          <h2>{t(active ? "in_progress" : "newCycle")}</h2>
          {active && <p><bdi>#{active.cycle_number}</bdi> · {active.sterilizer_name_snapshot}</p>}
          {canOperate(ws.role) && <Button asChild size="lg" className="hero-button">
            <Link href={link}>{active ? <Timer size={19} /> : <Plus size={21} />}
              {t(active ? "resume" : "start")}<DirectionArrow language={language} />
            </Link>
          </Button>}
        </div>
      </section>
      <Card className="device-card">
        <div className="device-top"><span className="device-icon"><Cpu size={24} /></span>
          {device && <span className="device-state"><i />{t(active?.sterilizer_id === device.id ? "in_progress" : "active")}</span>}</div>
        <p className="device-label">{t("selectedDevice")}</p>
        <h2>{device?.name ?? t("device")}</h2>
        {device ? <dl className="device-meta">
          <div><dt>{t("model")}</dt><dd dir="auto">{device.model}</dd></div>
          <div><dt>{t("serial")}</dt><dd dir="auto">{device.serial_number}</dd></div>
        </dl> : <p className="muted">{t("noDevice")}</p>}
      </Card>
    </div>
    <section className="dashboard-section" aria-labelledby="daily-summary">
      <div className="section-head"><h2 id="daily-summary">{t("summary")}</h2><span><CalendarDays size={15} />{t("today")}</span></div>
      <Suspense fallback={<ContentLoading language={language} />}><DashboardSummary summary={summary} language={language} /></Suspense>
    </section>
    <section className="dashboard-section" aria-labelledby="recent-activity">
      <div className="section-head"><h2 id="recent-activity"><History size={21} />{t("recent")}</h2>
        <Link className="text-link" href="/history">{t("viewHistory")}<DirectionArrow language={language} /></Link></div>
      <Suspense fallback={<ContentLoading language={language} />}><DashboardRecent recent={recent} language={language} zone={zone} /></Suspense>
    </section>
    <Link href="/reports" className="dashboard-reports text-link"><ArrowDownToLine size={17} />{t("reports")}<DirectionArrow language={language} /></Link>
  </div>;
}
