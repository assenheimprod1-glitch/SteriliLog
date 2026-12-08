"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useForm, useWatch, type FieldErrors } from "react-hook-form";
import { CircleCheck, CircleHelp, CircleX, ClipboardCheck, Gauge, Save, Signature as SignatureIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { BackLink, Feedback, Field, PageTitle } from "@/components/shared";
import { formatDate, clock, faultOptions, type Cycle, type Language, type Workspace } from "@/lib/domain";
import { translate } from "@/lib/i18n";
import { correctionSchema, finishSchema, type FinishInput } from "@/lib/validation";
import { enqueue, errorCode, pending, readLocal, removeLocal, retryable, send, storeQueue, writeLocal, type Command } from "@/lib/client";
import { useOnline, useQueue } from "@/components/shell";
import { Signature } from "./signature";

type Form = FinishInput & { reason: string };

export function Results({ ws, cycle, language, correction = false }: {
  ws: Workspace; cycle: Cycle; language: Language; correction?: boolean;
}) {
  const t = translate(language);
  const router = useRouter();
  const online = useOnline();
  const [problem, setProblem] = useState("");
  const actor = ws.profile.id;
  const queue = JSON.parse(useQueue(actor)) as ReturnType<typeof pending>;
  const entry = queue.find(row => row.command.id === cycle.id && row.command.action === "finish");
  const queued = Boolean(entry && !entry.error);
  const wasQueued = useRef(false);
  const key = "sterililog:" + actor + ":" + cycle.id + (correction ? ":correction" : ":finish");
  const schema = correction ? correctionSchema : finishSchema;
  const form = useForm<Form>({
    resolver: values => {
      const parsed = schema.safeParse(values);
      if (parsed.success) return { values, errors: {} };
      const errors: FieldErrors<Form> = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path[0] as keyof Form;
        if (field && !errors[field]) errors[field] = { type: issue.code, message: issue.message };
      }
      return { values: {}, errors };
    },
    defaultValues: {
      request_id: "", actual_temperature: cycle.actual_temperature ?? undefined, actual_pressure: cycle.actual_pressure ?? undefined,
      actual_duration_seconds: cycle.actual_duration_seconds ?? undefined,
      pressure_unit: cycle.pressure_unit ?? ws.business.preferences.pressure_unit,
      control_result: cycle.control_result ?? undefined, faults: faultOptions.find(v => v === cycle.faults) ?? "no_faults",
      issue_description: cycle.issue_description, device_cycle_number: cycle.device_cycle_number ?? "", result_notes: cycle.result_notes,
      signature: "", reason: "",
    },
  });
  const controlResult = useWatch({ control: form.control, name: "control_result" });
  const fault = useWatch({ control: form.control, name: "faults" });
  const signature = useWatch({ control: form.control, name: "signature" });
  const duration = useWatch({ control: form.control, name: "actual_duration_seconds" });
  const { errors, isSubmitting, isSubmitted } = form.formState;
  useEffect(() => {
    const last = readLocal<Partial<Form>>(key);
    const outbox = pending(actor).find(row => row.command.id === cycle.id && row.command.action === (correction ? "correct" : "finish"));
    form.reset({ ...form.getValues(), ...last, ...(outbox?.command.payload ?? {}), request_id: last?.request_id || crypto.randomUUID() });
    return form.subscribe({ formState: { values: true }, callback: ({ values }) => { writeLocal(key, values); } });
    // Restore only when the cycle or editor changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  useEffect(() => {
    if (queued) wasQueued.current = true;
    if (wasQueued.current && !entry) {
      removeLocal(key);
      router.replace("/cycles/" + cycle.id + "?saved=1");
      router.refresh();
    }
  }, [cycle.id, entry, key, queued, router]);

  const submit = form.handleSubmit(async values => {
    setProblem("");
    const command: Command = { action: correction ? "correct" : "finish", id: cycle.id, payload: schema.parse(values) };
    const queue = () => {
      if (!enqueue(actor, command)) setProblem("error");
    };
    if (!correction && (!online || pending(actor).some(row => row.command.action === "stop" && row.command.id === cycle.id && !row.error))) {
      queue();
      return;
    }
    try {
      await send(command);
      const list = pending(actor);
      if (list.some(row => row.command.id === cycle.id && row.command.action === command.action)) storeQueue(actor, list.filter(row => row.command.id !== cycle.id || row.command.action !== command.action));
      removeLocal(key);
      router.replace("/cycles/" + cycle.id + (correction ? "" : "?saved=1"));
      router.refresh();
    } catch (error) {
      if (!correction && retryable(error)) queue();
      else setProblem(errorCode(error));
    }
  }, () => setProblem("required"));
  const validation = (field: keyof Form) => errors[field] && t(field === "issue_description" ? "issueRequired" : field === "signature" ? "signatureRequired" : "fieldRequired");
  const zone = ws.business.timezone;
  const readings = [
    { key: "actual_temperature", presets: ws.business.preferences.temperatures, unit: "°C" },
    { key: "actual_pressure", presets: ws.business.preferences.pressures, unit: ws.business.preferences.pressure_unit },
  ] as const;
  return <div className="workflow">
    <BackLink href={correction ? "/cycles/" + cycle.id : "/dashboard"} language={language} />
    <PageTitle icon={<ClipboardCheck size={24} />} title={t(correction ? "correction" : "finishTitle")} description={t("cycle") + " #" + cycle.cycle_number} />
    <Card className="form-card">
      <div className="inline-meta">
        <span>{cycle.sterilizer_name_snapshot} · <bdi>{cycle.sterilizer_model_snapshot}</bdi> · <bdi>{cycle.serial_number_snapshot}</bdi></span>
        <span>{cycle.operator_name_snapshot}</span><span>{t(cycle.sterilization_method)}</span>
        <span>{cycle.cycle_instruments.map(i => t(i.instrument_name_snapshot) + " × " + i.quantity).join(" · ")}</span>
      </div>
      <div className="inline-meta times-meta">
        <span>{t("started")} <bdi>{formatDate(cycle.started_at, language, zone, { dateStyle: "short", timeStyle: "short" })}</bdi></span>
        {cycle.ended_at && <span>{t("ended")} <bdi>{formatDate(cycle.ended_at, language, zone, { dateStyle: "short", timeStyle: "short" })}</bdi></span>}
        {cycle.elapsed_seconds != null && <span>{t("elapsed")} <bdi>{clock(cycle.elapsed_seconds)}</bdi></span>}
      </div>
    </Card>
    {queued ? <Card className="form-card"><Feedback>{t("queued")}</Feedback><Button asChild variant="outline"><Link href="/dashboard">{t("home")}</Link></Button></Card> :
    <form className="form-stack" onSubmit={submit} noValidate>
      <Card className="form-card">
        <h2 className="form-heading"><Gauge size={20} />{t("actual")}</h2><p className="muted">{t("readDevice")}</p>
        <div className="form-grid">
          {readings.map(({ key, presets, unit }) => <div className="form-stack compact-stack" key={key}>
            <Field label={t(key) + (key === "actual_temperature" ? " (°C)" : "")} error={validation(key)}>
              <Input type="number" step="any" inputMode="decimal" placeholder="—" {...form.register(key, { valueAsNumber: true })} /></Field>
            <div className="chips">{presets.map(n => <Button key={n} size="sm" variant="outline" onClick={() => {
              form.setValue(key, n, { shouldValidate: isSubmitted });
              if (key === "actual_pressure") form.setValue("pressure_unit", unit);
            }}><bdi>{n} {unit}</bdi></Button>)}</div>
          </div>)}
          <Field label={t("pressure_unit")} error={validation("pressure_unit")}><Input maxLength={24} {...form.register("pressure_unit")} /></Field>
          <Field label={t("actual_duration_seconds") + " (" + t("minutes") + ")"} error={validation("actual_duration_seconds")}>
            <Input type="number" step="any" inputMode="decimal" min="0" placeholder="—" value={duration == null || Number.isNaN(duration) ? "" : Number((duration / 60).toFixed(2))}
              onChange={e => form.setValue("actual_duration_seconds", Math.round(e.currentTarget.valueAsNumber * 60), { shouldValidate: isSubmitted })} /></Field>
          <Field label={t("device_cycle_number") + " · " + t("optional")}><Input {...form.register("device_cycle_number")} maxLength={120} /></Field>
        </div>
      </Card>
      <Card className="form-card">
        <fieldset className="form-stack compact-stack">
          <legend className="form-heading">{t("control_result")}</legend>
          <div className="result-options">{([{ value: "pass", icon: CircleCheck }, { value: "fail", icon: CircleX }, { value: "not_checked", icon: CircleHelp }] as const)
            .map(({ value, icon: Icon }) => <label className={"result-option result-" + value} key={value}>
              <input type="radio" value={value} {...form.register("control_result")} /><Icon size={22} />{t(value)}</label>)}</div>
          {errors.control_result && <span className="field-error" role="alert">{t("fieldRequired")}</span>}
        </fieldset>
        <div className="form-grid">
          <Field label={t("faults")}><select className="field-control" {...form.register("faults")}>{faultOptions.map(key => <option key={key} value={key}>{t(key)}</option>)}</select></Field>
          <Field label={t("issue_description") + (controlResult === "fail" || fault === "other" ? " *" : "")} error={validation("issue_description")}>
            <Input {...form.register("issue_description")} maxLength={3000} /></Field>
        </div>
        <Field label={t("result_notes")}><textarea className="field-control" {...form.register("result_notes")} maxLength={3000} /></Field>
      </Card>
      <Card className="form-card">
        {correction ? <Field label={t("correctionReason")} error={validation("reason")}><textarea className="field-control" {...form.register("reason")} maxLength={3000} /></Field> :
          <><h2 className="form-heading"><SignatureIcon size={20} />{t("signature")}</h2>
            <Signature label={t("signature")} clear={t("clear")} placeholder={t("signHere")} value={signature}
              onChange={value => form.setValue("signature", value, { shouldValidate: isSubmitted })} />
            {errors.signature && <p className="field-error" role="alert">{t("signatureRequired")}</p>}</>}
      </Card>
      {(problem || entry?.error) && <Feedback error>{t(problem || "syncError")}</Feedback>}
      <Button type="submit" size="lg" disabled={isSubmitting}><Save size={19} />{t(correction ? "save" : "saveCycle")}</Button>
    </form>}
  </div>;
}
