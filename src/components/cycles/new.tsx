"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CalendarClock, CirclePlus, Cpu, Minus, Plus, RotateCcw, Scissors, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { BackLink, DirectionArrow, Feedback, Field, PageTitle } from "@/components/shared";
import { useOnline } from "@/components/shell";
import { formatDate, selectedSterilizer, type Cycle, type Language, type Workspace } from "@/lib/domain";
import { translate } from "@/lib/i18n";
import { startSchema, type StartInput } from "@/lib/validation";
import { errorCode, readLocal, removeLocal, send, writeLocal } from "@/lib/client";

export function NewCycle({ ws, language, last, repeat, now, nextNumbers }: {
  ws: Workspace; language: Language; last: Cycle | null; repeat: Cycle | null; now: string; nextNumbers: Record<string, number>;
}) {
  const t = translate(language);
  const router = useRouter();
  const online = useOnline();
  const device = selectedSterilizer(ws);
  const [problem, setProblem] = useState("");
  const key = "sterililog:" + ws.profile.id + ":start";
  const defaultFor = (id: string) => ws.programs.find(p => p.sterilizer_id === id && p.is_active && p.is_default);
  const initialProgram = defaultFor(device?.id ?? "");
  const { register, control, setValue, getValues, handleSubmit, reset, subscribe, formState } = useForm<StartInput>({
    resolver: zodResolver(startSchema),
    defaultValues: {
      request_id: "", sterilizer_id: device?.id ?? "", program_id: initialProgram?.id ?? null,
      method: initialProgram?.method ?? device?.default_method ?? "steam", instruments: [], notes: "",
    },
  });
  const id = useWatch({ control, name: "sterilizer_id" });
  const programId = useWatch({ control, name: "program_id" });
  const method = useWatch({ control, name: "method" });
  const picked = useWatch({ control, name: "instruments" });
  const selected = ws.sterilizers.find(s => s.id === id);
  const active = ws.active.find(c => c.sterilizer_id === id);
  const instruments = ws.instruments.filter(i => i.is_active);
  const programs = ws.programs.filter(p => p.sterilizer_id === id && p.is_active);
  const program = programs.find(p => p.id === programId);
  const methods = [...new Set([...ws.business.preferences.methods, selected?.default_method ?? "steam", ...programs.map(p => p.method)])];

  function copy(c: Cycle) {
    const compatible = ws.sterilizers.some(s => s.id === c.sterilizer_id && s.is_active);
    const sterilizerId = compatible ? c.sterilizer_id : device?.id ?? "";
    const current = ws.sterilizers.find(s => s.id === sterilizerId);
    const program = ws.programs.find(p => p.id === c.program_id && p.sterilizer_id === sterilizerId && p.is_active);
    const allowedMethod = ws.business.preferences.methods.includes(c.sterilization_method) || current?.default_method === c.sterilization_method;
    reset({ request_id: crypto.randomUUID(), sterilizer_id: sterilizerId, program_id: program?.id ?? null,
      method: program?.method ?? (allowedMethod ? c.sterilization_method : current?.default_method ?? "steam"), notes: "",
      instruments: c.cycle_instruments.filter(i => instruments.some(a => a.id === i.instrument_type_id))
        .map(i => ({ id: i.instrument_type_id, quantity: i.quantity })) });
  }

  useEffect(() => {
    if (repeat) copy(repeat);
    else {
      const saved = readLocal<StartInput>(key);
      if (saved && ws.sterilizers.some(s => s.id === saved.sterilizer_id && s.is_active)) {
        const validProgram = ws.programs.some(p => p.id === saved.program_id && p.is_active && p.sterilizer_id === saved.sterilizer_id && p.method === saved.method);
        reset({ ...saved, program_id: validProgram ? saved.program_id : null, instruments: saved.instruments.filter(i => instruments.some(row => row.id === i.id)) });
      } else setValue("request_id", crypto.randomUUID());
    }
    return subscribe({ formState: { values: true }, callback: ({ values }) => { writeLocal(key, values); } });
    // Load a draft once per workspace and repeat source.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, repeat?.id]);

  const toggle = (instrument: string, quantity: number) => {
    const current = getValues("instruments");
    const found = current.some(i => i.id === instrument);
    const next = found ? current.filter(i => i.id !== instrument) : [...current, { id: instrument, quantity }];
    setValue("instruments", next, { shouldValidate: formState.isSubmitted });
  };
  const quantity = (instrument: string, amount: number) => {
    setValue("instruments", getValues("instruments").map(row => row.id === instrument ? { ...row, quantity: amount } : row),
      { shouldValidate: formState.isSubmitted });
  };

  const submit = handleSubmit(async p => {
    setProblem("");
    if (!online) { setProblem("onlineRequired"); return; }
    try {
      const cycle = await send({ action: "start", payload: p });
      removeLocal(key);
      router.replace("/cycles/" + cycle + "/active");
      router.refresh();
    } catch (error) { setProblem(errorCode(error)); }
  }, () => setProblem("required"));

  return <div className="workflow">
    <BackLink href="/dashboard" language={language} />
    <PageTitle icon={<CirclePlus size={23} />} title={t("newCycle")} description={t("chooseInstruments")}>
      {last && <Button variant="outline" onClick={() => copy(last)}><RotateCcw size={16} />{t("repeatLast")}</Button>}
    </PageTitle>
    <form className="form-stack" onSubmit={submit}>
      <Card className="form-card">
        <h2 className="form-heading"><Cpu size={19} />{t("device")}</h2>
        <div className="form-grid">
          <Field label={t("device")}><select className="field-control" value={id} onChange={e => {
            const newId = e.currentTarget.value;
            const preset = defaultFor(newId);
            setValue("sterilizer_id", newId);
            setValue("method", preset?.method ?? ws.sterilizers.find(s => s.id === newId)?.default_method ?? "steam");
            setValue("program_id", preset?.id ?? null);
          }}><option value="" disabled>{t("device")}</option>{ws.sterilizers.filter(s => s.is_active).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
          <div className="context-block"><CalendarClock size={19} /><div><strong>{t("cycle")} {nextNumbers[id] ? <bdi>#{nextNumbers[id]}</bdi> : ""}</strong>
            <p>{formatDate(now, language, ws.business.timezone, { dateStyle: "medium", timeStyle: "short" })}</p></div></div>
        </div>
        {selected && <div className="inline-meta"><span>{t("model")} <bdi>{selected.model}</bdi></span><span>{t("serial")} <bdi>{selected.serial_number}</bdi></span>
          <span>{t("operator")} {ws.profile.full_name}</span></div>}
        <details className="subtle-details"><summary>{t("operatorId")}</summary><bdi>{ws.profile.id}</bdi></details>
      </Card>
      <Card className="form-card">
        <h2 className="form-heading"><Scissors size={19} />{t("instruments")}</h2>
        <div className="instrument-picker">{instruments.map(item => {
          const choice = picked.find(i => i.id === item.id);
          return <div key={item.id} className={"instrument-option" + (choice ? " instrument-selected" : "")}>
            <button type="button" className="instrument-toggle" aria-pressed={Boolean(choice)} onClick={() => toggle(item.id, item.default_quantity)}><Scissors size={16} />{t(item.name)}</button>
            {choice && <div className="counter" dir="ltr">
              <Button size="icon" variant="ghost" aria-label={t("quantity") + " −"} onClick={() => quantity(item.id, Math.max(1, choice.quantity - 1))}><Minus size={16} /></Button>
              <Input type="number" value={Number.isNaN(choice.quantity) ? "" : choice.quantity} min="1" max="10000" aria-label={t("quantity") + " " + t(item.name)}
                onChange={e => quantity(item.id, e.currentTarget.valueAsNumber)} />
              <Button size="icon" variant="ghost" aria-label={t("quantity") + " +"} onClick={() => quantity(item.id, Math.min(10000, (choice.quantity || 0) + 1))}><Plus size={16} /></Button>
            </div>}
          </div>;
        })}</div>
        {!!formState.errors.instruments && <p className="field-error" role="alert">{t("fieldRequired")}</p>}
        {!instruments.length && <Link className="text-link" href="/settings">{t("noInstruments")}</Link>}
      </Card>
      <Card className="form-card">
        <h2 className="form-heading"><SlidersHorizontal size={19} />{t("method")}</h2>
        <div className="form-grid">
          <Field label={t("method")}><select className="field-control" value={method} onChange={e => {
            setValue("method", e.currentTarget.value);
            if (program && program.method !== e.currentTarget.value) setValue("program_id", null);
          }}>{methods.map(m => <option value={m} key={m}>{t(m)}</option>)}</select></Field>
          <Field label={t("program")}><select className="field-control" value={programId ?? ""} onChange={e => {
            const picked = programs.find(p => p.id === e.currentTarget.value);
            setValue("program_id", picked?.id ?? null);
            if (picked) setValue("method", picked.method);
          }}><option value="">{t("noProgram")}</option>{programs.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
        </div>
        {program && <p className="target-note"><strong>{t("targets")}</strong> {[
          program.target_temperature != null ? program.target_temperature + " °C" : null,
          program.target_pressure != null ? program.target_pressure + " " + program.pressure_unit : null,
          program.expected_duration_seconds != null ? Math.round(program.expected_duration_seconds / 60) + " " + t("minutes") : null,
        ].filter(Boolean).join(" · ") || "—"}</p>}
        <details><summary>{t("notes")} · {t("optional")}</summary><textarea className="field-control" maxLength={3000} aria-label={t("notes")} {...register("notes")} /></details>
      </Card>
      {problem && <Feedback error>{t(problem)}</Feedback>}
      {!online && <Feedback error>{t("onlineRequired")}</Feedback>}
      {active ? <Button asChild size="lg"><Link href={"/cycles/" + active.id + "/active"}>{t("resume")}<DirectionArrow language={language} /></Link></Button> :
        <Button type="submit" size="lg" disabled={formState.isSubmitting || !online || !device || !instruments.length}><Plus size={21} />{t("start")}<DirectionArrow language={language} /></Button>}
    </form>
  </div>;
}
