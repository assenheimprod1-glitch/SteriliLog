import Link from "next/link";
import Form from "next/form";
import type { ReactNode } from "react";
import { CalendarDays, History as HistoryIcon, Filter, Search, FileBarChart2 } from "lucide-react";
import { formatDate, type Cycle, type Language, type Workspace } from "@/lib/domain";
import { translate } from "@/lib/i18n";
import { type Query, value } from "@/lib/data/shared";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Card } from "./ui/card";
import { DirectionArrow, Empty, Field, InstrumentIcon, PageTitle, StatusBadge } from "./shared";

export function CycleList({ cycles, language, zone, compact }: { cycles: Cycle[]; language: Language; zone: string; compact?: boolean }) {
  const t = translate(language);
  if (!cycles.length) return <Card><Empty title={t("empty")} hint={t("emptyHint")} /></Card>;
  const time = (c: Cycle) => formatDate(c.started_at, language, zone, { hour: "2-digit", minute: "2-digit" });
  const instruments = (c: Cycle) => c.cycle_instruments.map(i => t(i.instrument_name_snapshot) + " × " + i.quantity).join(" · ");
  const duration = (c: Cycle) => c.actual_duration_seconds == null ? "—" : Math.floor(c.actual_duration_seconds / 60) + " " + t("minutes");
  return <div className="cycle-list">
    <div className="table-wrap"><table className="cycle-table">
      <thead><tr>
        <th>{t("cycle")}</th><th>{t("date")} / {t("time")}</th><th>{t("instruments")}</th>
        {!compact && <th>{t("operator")}</th>}<th>{t("duration")}</th><th>{t("control_result")}</th><th><span className="sr-only">{t("more")}</span></th>
      </tr></thead><tbody>{cycles.map(c => <tr key={c.id}>
        <th><Link className="cycle-id" href={"/cycles/" + c.id} dir="ltr">#{c.cycle_number}</Link></th>
        <td><span className="date-cell">{formatDate(c.started_at, language, zone, { day: "numeric", month: "short" })}<span>·</span><bdi>{time(c)}</bdi></span></td>
        <td><span className="instrument-cell"><InstrumentIcon name={c.cycle_instruments[0]?.instrument_name_snapshot} />{instruments(c)}</span></td>
        {!compact && <td>{c.operator_name_snapshot}</td>}<td>{duration(c)}</td><td><StatusBadge cycle={c} language={language} /></td>
        <td><Link className="row-link" href={"/cycles/" + c.id} aria-label={t("more") + " #" + c.cycle_number}><DirectionArrow language={language} /></Link></td>
      </tr>)}</tbody>
    </table></div>
    <div className="cycle-cards">{cycles.map(c => <Link className="cycle-card" key={c.id} href={"/cycles/" + c.id}>
      <div><strong><bdi>#{c.cycle_number}</bdi></strong><StatusBadge cycle={c} language={language} /></div>
      <div><span className="instrument-cell"><InstrumentIcon name={c.cycle_instruments[0]?.instrument_name_snapshot} />{instruments(c)}</span><span>{duration(c)}</span></div>
      <div className="muted"><span>{formatDate(c.started_at, language, zone)} · <bdi>{time(c)}</bdi>{!compact && " · " + c.operator_name_snapshot}</span>
        <DirectionArrow language={language} /></div>
    </Link>)}</div>
  </div>;
}

export function HistoryPage({ ws, language, query, operatorList, children }: {
  ws: Pick<Workspace, "sterilizers" | "instruments">; language: Language; query: Query; operatorList: string[]; children: ReactNode;
}) {
  const t = translate(language);
  return <>
    <PageTitle icon={<HistoryIcon size={24} />} title={t("history")} description={t("historyHint")}>
      <Button asChild variant="outline"><Link href="/reports"><FileBarChart2 size={18} />{t("reports")}</Link></Button>
    </PageTitle>
    <Card className="form-card">
      <Form action="/history" key={JSON.stringify(query)} className="form-stack">
        <div className="history-search"><label className="search-box"><Search size={19} /><Input name="q" aria-label={t("search")} placeholder={t("search")} defaultValue={value(query, "q")} /></label>
          <Button type="submit"><Filter size={17} />{t("apply")}</Button></div>
        <details open={Boolean(value(query, "period") || value(query, "sterilizer") || value(query, "instrument") || value(query, "status") || value(query, "operator") || value(query, "result"))}>
          <summary>{t("filters")}</summary>
          <div className="form-grid history-filters">
            <Field label={t("period")}><select className="field-control" name="period" defaultValue={value(query, "period") ?? ""}>
              <option value="">{t("all")}</option>{["today", "week", "last30", "month", "custom"].map(key => <option key={key} value={key}>{t(key)}</option>)}</select></Field>
            <Field label={t("from")}><Input type="date" name="from" defaultValue={value(query, "from")} /></Field>
            <Field label={t("to")}><Input type="date" name="to" defaultValue={value(query, "to")} /></Field>
            <Field label={t("device")}><select className="field-control" name="sterilizer" defaultValue={value(query, "sterilizer") ?? ""}>
              <option value="">{t("all")}</option>{ws.sterilizers.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
            <Field label={t("operator")}><select className="field-control" name="operator" defaultValue={value(query, "operator") ?? ""}>
              <option value="">{t("all")}</option>{operatorList.map(name => <option value={name} key={name}>{name}</option>)}</select></Field>
            <Field label={t("control_result")}><select className="field-control" name="result" defaultValue={value(query, "result") ?? ""}>
              <option value="">{t("all")}</option>{["pass", "fail", "not_checked"].map(key => <option key={key} value={key}>{t(key)}</option>)}</select></Field>
            <Field label={t("instruments")}><select className="field-control" name="instrument" defaultValue={value(query, "instrument") ?? ""}>
              <option value="">{t("all")}</option>{ws.instruments.map(i => <option key={i.id} value={i.id}>{t(i.name)}</option>)}</select></Field>
            <Field label={t("status")}><select className="field-control" name="status" defaultValue={value(query, "status") ?? ""}>
              <option value="">{t("all")}</option>{["in_progress", "awaiting_results", "completed", "cancelled"].map(key => <option key={key} value={key}>{t(key)}</option>)}</select></Field>
          </div>
          <div className="form-actions"><Button asChild variant="ghost"><Link href="/history">{t("reset")}</Link></Button></div>
        </details>
      </Form>
    </Card>
    {children}
  </>;
}

export function HistoryResults({ cycles, language, zone, query, page, pages }: {
  cycles: Cycle[]; language: Language; zone: string; query: Query; page: number; pages: number;
}) {
  const t = translate(language);
  const href = (index: number) => {
    const params = new URLSearchParams();
    for (const [key, val] of Object.entries(query)) if (typeof val === "string" && key !== "page") params.set(key, val);
    params.set("page", String(index));
    return "/history?" + params.toString();
  };
  return <>
    <CycleList cycles={cycles} language={language} zone={zone} />
    {pages > 1 && <nav className="pagination"><CalendarDays size={16} /><span>{t("pageCount", { page, pages })}</span>
      {page > 1 && <Button asChild size="sm" variant="outline"><Link href={href(page - 1)}>{t("previous")}</Link></Button>}
      {page < pages && <Button asChild size="sm" variant="outline"><Link href={href(page + 1)}>{t("next")}</Link></Button>}
    </nav>}
  </>;
}
