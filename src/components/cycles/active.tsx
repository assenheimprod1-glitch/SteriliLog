"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { CircleStop, Clock3, Timer, X } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { BackLink, Feedback, Field, PageTitle, StatusBadge } from "@/components/shared";
import { canOperate, clock, elapsedSeconds, formatDate, runningCycleSummary, type Cycle, type Language, type WorkspaceContext } from "@/lib/domain";
import { translate } from "@/lib/i18n";
import { enqueue, errorCode, pending, retryable, send } from "@/lib/client";
import { Results } from "./results";
import { useOnline, useQueue, useUpdateRunningCycle } from "@/components/shell";

function CycleTimer({ started, now }: { started: string; now: string }) {
  const [time, setTime] = useState(Date.parse(now));
  useEffect(() => {
    const tick = () => setTime(Date.now());
    const firstTick = window.setTimeout(tick, 0);
    const interval = window.setInterval(tick, 1000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearTimeout(firstTick);
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);
  return <strong role="timer" dir="ltr">{clock(elapsedSeconds(started, time))}</strong>;
}

export function ActiveCycle({ ws, cycle, language, now }: { ws: WorkspaceContext; cycle: Cycle; language: Language; now: string }) {
  const t = translate(language);
  const router = useRouter();
  const online = useOnline();
  const updateRunning = useUpdateRunningCycle();
  const [cancelOpen, setCancelOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState("");
  const [problem, setProblem] = useState("");
  const queue = JSON.parse(useQueue(ws.profile.id)) as ReturnType<typeof pending>;
  const queuedStop = queue.find(row => !row.error && row.command.id === cycle.id && row.command.action === "stop");
  const stopped = (queuedStop?.command.payload as { observed_end?: string } | undefined)?.observed_end;
  useEffect(() => {
    updateRunning(cycle.id, runningCycleSummary(cycle));
  }, [cycle, updateRunning]);

  async function finish() {
    if (busy) return;
    setBusy(true);
    setProblem("");
    const observedEnd = new Date().toISOString();
    const queue = () => {
      if (!enqueue(ws.profile.id, { action: "stop", id: cycle.id, payload: { observed_end: observedEnd } })) setProblem("error");
    };
    try {
      if (!online) queue();
      else {
        await send({ action: "stop", id: cycle.id, payload: {} }, ws.profile.id);
        updateRunning(cycle.id, null);
        router.replace("/cycles/" + cycle.id + "/finish");
      }
    } catch (error) {
      if (retryable(error)) queue();
      else setProblem(errorCode(error));
    } finally { setBusy(false); }
  }

  async function cancel(e: React.FormEvent) {
    e.preventDefault();
    if (busy || !reason.trim()) return;
    setBusy(true);
    setProblem("");
    try {
      await send({ action: "cancel", id: cycle.id, payload: { reason } }, ws.profile.id);
      updateRunning(cycle.id, null);
      router.replace("/cycles/" + cycle.id);
    } catch (error) { setProblem(errorCode(error)); }
    finally { setBusy(false); }
  }

  if (stopped) return <Results ws={ws} language={language} cycle={{ ...cycle, status: "awaiting_results", ended_at: stopped,
    elapsed_seconds: elapsedSeconds(cycle.started_at, Date.parse(stopped)) }} />;
  return <div className="workflow">
    <BackLink href="/dashboard" language={language} />
    <PageTitle icon={<Timer size={24} />} title={t("cycle") + " #" + cycle.cycle_number}><StatusBadge cycle={cycle} language={language} /></PageTitle>
    <Card className="timer-card">
      <div className="timer-dial">
        <div className="timer-face">
          <Clock3 size={24} aria-hidden="true" />
          <CycleTimer started={cycle.started_at} now={now} />
          <span>{t("elapsed")}</span>
        </div>
      </div>
      <div className="timer-context">
        <h2>{cycle.sterilizer_name_snapshot}</h2>
        <dl className="timer-meta">
          <div><dt>{t("started")}</dt><dd><time dateTime={cycle.started_at} dir="auto">
            {formatDate(cycle.started_at, language, ws.business.timezone, { dateStyle: "short", timeStyle: "short" })}
          </time></dd></div>
          <div><dt>{t("method")}</dt><dd>{t(cycle.sterilization_method)}</dd></div>
          {cycle.program_snapshot && <div><dt>{t("program")}</dt><dd>{cycle.program_snapshot.name}</dd></div>}
        </dl>
        <div className="chips">{cycle.cycle_instruments.map(i =>
          <span className="plain-chip" key={i.id}>{t(i.instrument_name_snapshot)} · {i.quantity}</span>
        )}</div>
      </div>
    </Card>
    <p className="muted">{t("documentOnly")}</p>
    {problem && <Feedback error>{t(problem)}</Feedback>}
    {canOperate(ws.role) && <div className="form-stack">
      <Button size="lg" onClick={finish} disabled={busy}><CircleStop size={20} />{t("finish")}</Button>
      {!cancelOpen && <Button variant="ghost" onClick={() => setCancelOpen(true)}><X size={18} />{t("cancel")}</Button>}
      {cancelOpen && <Card className="form-card"><form className="form-stack" onSubmit={cancel}>
        <Field label={t("cancelReason")}><Input required maxLength={3000} value={reason} onChange={e => setReason(e.currentTarget.value)} /></Field>
        <div className="form-actions"><Button variant="outline" onClick={() => setCancelOpen(false)}>{t("back")}</Button>
          <Button variant="destructive" type="submit" disabled={busy || !reason.trim() || !online}>{t("confirmCancel")}</Button></div>
      </form></Card>}
    </div>}
  </div>;
}
