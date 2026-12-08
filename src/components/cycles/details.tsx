import Link from "next/link";
import type { ReactNode } from "react";
import { ClipboardList, Download, FilePenLine, Repeat2, Timer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { BackLink, Feedback, PageTitle, StatusBadge } from "@/components/shared";
import { canOperate, clock, formatDate, type Correction, type Cycle, type Language, type WorkspaceContext } from "@/lib/domain";
import { translate } from "@/lib/i18n";
import { ShareReport } from "@/components/reports";

export function CycleDetails({ ws, cycle, language, children, saved }: {
  ws: WorkspaceContext; cycle: Cycle; language: Language; children: ReactNode; saved: boolean;
}) {
  const t = translate(language);
  const zone = ws.business.timezone;
  const time = (value: string) => formatDate(value, language, zone, { dateStyle: "medium", timeStyle: "medium" });
  const pdf = "/api/reports?id=" + cycle.id + "&format=pdf";
  const fields = [
    [t("date"), formatDate(cycle.started_at, language, zone)],
    [t("started"), time(cycle.started_at)],
    [t("ended"), cycle.ended_at && time(cycle.ended_at)],
    [t("elapsed"), cycle.elapsed_seconds != null ? clock(cycle.elapsed_seconds) : null],
    [t("device"), cycle.sterilizer_name_snapshot], [t("model"), cycle.sterilizer_model_snapshot], [t("serial"), cycle.serial_number_snapshot],
    [t("operator"), cycle.operator_name_snapshot], [t("device_cycle_number"), cycle.device_cycle_number],
    [t("instruments"), cycle.cycle_instruments.map(i => t(i.instrument_name_snapshot) + " × " + i.quantity).join("\n")],
    [t("method"), t(cycle.sterilization_method)], [t("program"), cycle.program_snapshot?.name],
    [t("actual_temperature"), cycle.actual_temperature != null ? cycle.actual_temperature + " °C" : null],
    [t("actual_pressure"), cycle.actual_pressure != null ? cycle.actual_pressure + " " + cycle.pressure_unit : null],
    [t("actual_duration_seconds"), cycle.actual_duration_seconds != null ? clock(cycle.actual_duration_seconds) : null],
    [t("control_result"), cycle.control_result && t(cycle.control_result)], [t("faults"), cycle.faults && t(cycle.faults)],
    [t("issue_description"), cycle.issue_description], [t("notes"), cycle.notes], [t("result_notes"), cycle.result_notes],
    ...(cycle.cancellation_reason ? [[t("cancelReason"), cycle.cancellation_reason]] : []),
  ];
  return <div className="workflow">
    <BackLink href="/history" language={language} />
    <PageTitle icon={<ClipboardList size={24} />} title={t("cycle") + " #" + cycle.cycle_number} description={t("details")}>
      <StatusBadge cycle={cycle} language={language} />
    </PageTitle>
    {saved && <Feedback>{t("cycleSaved")}</Feedback>}
    <Card className="form-card"><dl className="details-grid">{fields.map(([label, value]) =>
      <div key={label}><dt>{label}</dt><dd dir="auto">{value || "—"}</dd></div>)}</dl></Card>
    <div className="form-actions">
      {cycle.status === "in_progress" && <Button asChild><Link href={"/cycles/" + cycle.id + "/active"}><Timer size={17} />{t("resume")}</Link></Button>}
      {cycle.status === "awaiting_results" && canOperate(ws.role) && <Button asChild><Link href={"/cycles/" + cycle.id + "/finish"}>{t("finishTitle")}</Link></Button>}
      {canOperate(ws.role) && <Button asChild variant="outline"><Link href={"/cycles/new?repeat=" + cycle.id}><Repeat2 size={16} />{t("repeat")}</Link></Button>}
      <Button asChild variant="outline"><a href={pdf}><Download size={16} />{t("downloadPdf")}</a></Button>
      <ShareReport href={pdf} language={language} />
      {cycle.status === "completed" && canOperate(ws.role) && <Button asChild variant="outline"><Link href={"/cycles/" + cycle.id + "/correct"}>
        <FilePenLine size={16} />{t("correction")}</Link></Button>}
      {saved && <Button asChild><Link href="/dashboard">{t("home")}</Link></Button>}
    </div>
    {children}
  </div>;
}

export function CycleAttachments({ cycle, language, zone, audit, signature }: {
  cycle: Cycle; language: Language; zone: string; audit: Correction[]; signature: string | null;
}) {
  const t = translate(language);
  const time = (value: string) => formatDate(value, language, zone, { dateStyle: "medium", timeStyle: "medium" });
  const resultValue = (field: string, value: string | number | null) => {
    if (value == null || value === "") return "—";
    if (field === "control_result" || field === "faults") return t(String(value));
    if (field === "actual_duration_seconds" && typeof value === "number") return clock(value);
    return value;
  };
  return <>
    {signature && <Card className="form-card"><h2 className="form-heading">{t(audit.length ? "originalSignature" : "signature")}</h2>
      {/* The authenticated page has a short-lived URL to a private object. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="signature-preview" src={signature} alt={t("signature")} width={300} height={112} decoding="async" referrerPolicy="no-referrer" />
      {cycle.signed_at && <p className="muted">{time(cycle.signed_at)}</p>}
    </Card>}
    {audit.length > 0 && <Card className="form-card">
      <h2 className="form-heading">{t("corrections")}</h2>
      {audit.map(row => <details key={row.id}><summary>{time(row.created_at)} · {row.operator_name}</summary>
        <p>{row.reason}</p><dl className="details-grid">
          {Object.entries(row.new_values).filter(([key, value]) => row.previous_values[key] !== value).map(([key, value]) =>
            <div key={key}><dt>{t(key)}</dt><dd dir="auto">{resultValue(key, row.previous_values[key])} → {resultValue(key, value)}</dd></div>)}
        </dl>
      </details>)}
    </Card>}
  </>;
}
