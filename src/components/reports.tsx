"use client";

import { useState } from "react";
import { CalendarRange, Download, FileBarChart2, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Feedback, Field, PageTitle } from "@/components/shared";
import { dates, languages, type Language, type Workspace } from "@/lib/domain";
import { languageNames, translate } from "@/lib/i18n";

export function ShareReport({ href, language }: { href: string; language: Language }) {
  const t = translate(language);
  const [ready, setReady] = useState<File>();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  async function share() {
    if (ready) {
      try { await navigator.share({ files: [ready], title: t("reportTitle") }); setReady(undefined); }
      catch (error) { if (!(error instanceof DOMException && error.name === "AbortError")) setFailed(true); }
      return;
    }
    setBusy(true);
    setFailed(false);
    try {
      const response = await fetch(href, { cache: "no-store" });
      if (!response.ok) throw new Error("Report unavailable");
      const file = new File([await response.blob()], "SteriliLog.pdf", { type: "application/pdf" });
      if (navigator.canShare?.({ files: [file] })) {
        setReady(file);
        if (navigator.userActivation?.isActive) { await navigator.share({ files: [file], title: t("reportTitle") }); setReady(undefined); }
      } else {
        const url = URL.createObjectURL(file);
        const link = document.createElement("a");
        link.href = url;
        link.download = file.name;
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 5000);
      }
    } catch (error) { if (!(error instanceof DOMException && error.name === "AbortError")) setFailed(true); }
    finally { setBusy(false); }
  }
  return <><Button variant={ready ? "default" : "outline"} disabled={busy} onClick={share}><Share2 size={16} />{t(busy ? "loading" : "share")}</Button>
    {failed && <Feedback error>{t("error")}</Feedback>}</>;
}

export function Reports({ ws, language, now }: { ws: Pick<Workspace, "business" | "sterilizers">; language: Language; now: string }) {
  const t = translate(language);
  const [period, setPeriod] = useState("today");
  const today = dates(ws.business.timezone, "today", new Date(now));
  const [from, setFrom] = useState(today.from);
  const [to, setTo] = useState(today.to);
  return <div className="workflow">
    <PageTitle icon={<FileBarChart2 size={24} />} title={t("reports")} description={t("reportHint")} />
    <Card className="form-card">
      <h2 className="form-heading"><CalendarRange size={18} />{t("reportTitle")}</h2>
      <form className="form-stack" action="/api/reports" method="get">
        <div className="form-grid">
          <Field label={t("period")}><select className="field-control" name="period" value={period} onChange={e => {
            const selected = e.currentTarget.value;
            setPeriod(selected);
            if (selected !== "custom") { const values = dates(ws.business.timezone, selected, new Date(now)); setFrom(values.from); setTo(values.to); }
          }}>{["today", "week", "month", "custom"].map(key => <option key={key} value={key}>{t(key)}</option>)}</select></Field>
          <Field label={t("device")}><select className="field-control" name="sterilizer"><option value="">{t("all")}</option>
            {ws.sterilizers.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
          <Field label={t("from")}><Input type="date" name="from" required max={to} value={from} readOnly={period !== "custom"} onChange={e => setFrom(e.currentTarget.value)} /></Field>
          <Field label={t("to")}><Input type="date" name="to" required min={from} value={to} readOnly={period !== "custom"} onChange={e => setTo(e.currentTarget.value)} /></Field>
          <Field label={t("reportLanguage")}><select className="field-control" name="language" defaultValue={ws.business.preferences.report_language}>
            <option value="all">{t("trilingual")}</option>{languages.map(key => <option key={key} value={key}>{languageNames[key]}</option>)}</select></Field>
        </div>
        <div className="form-actions"><Button type="submit" name="format" value="csv" variant="outline"><Download size={17} />{t("downloadCsv")}</Button>
          <Button type="submit" name="format" value="pdf"><Download size={17} />{t("downloadPdf")}</Button></div>
      </form>
    </Card>
  </div>;
}
