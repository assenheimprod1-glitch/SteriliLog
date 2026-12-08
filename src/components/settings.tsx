"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Building2, Cpu, Download, FileBarChart2, LogOut, Plus, Scissors, Settings2, SlidersHorizontal, UserRound } from "lucide-react";
import { signOut } from "@/app/auth/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Feedback, Field, PageTitle } from "@/components/shared";
import { errorCode, leaveDevice, send } from "@/lib/client";
import { languages, type Language, type Workspace } from "@/lib/domain";
import { languageNames, type Translator, translate } from "@/lib/i18n";

const fieldValue = (form: FormData, field: string) => String(form.get(field) ?? "").trim();
const checked = (form: FormData, field: string) => form.has(field);
const list = (input: string) => [...new Set(input.split(",").map(s => s.trim()).filter(Boolean))];
const numeric = (data: FormData, key: string) => fieldValue(data, key) === "" ? null : Number(fieldValue(data, key));

function EditForm({ action, t, children, payload, onDone }: {
  action: string; t: Translator; children: ReactNode; payload: (form: FormData) => unknown; onDone?: () => void;
}) {
  const router = useRouter();
  const [feedback, setFeedback] = useState({ code: "", error: false });
  const [busy, setBusy] = useState(false);
  return <form className="form-stack" onSubmit={async e => {
    e.preventDefault();
    setBusy(true);
    setFeedback({ code: "", error: false });
    try {
      await send({ action, payload: payload(new FormData(e.currentTarget)) });
      setFeedback({ code: "saved", error: false });
      onDone?.();
      router.refresh();
    } catch (reason) { setFeedback({ code: errorCode(reason), error: true }); }
    finally { setBusy(false); }
  }}>
    {children}
    {feedback.code && <Feedback error={feedback.error}>{t(feedback.code)}</Feedback>}
    <div className="form-actions"><Button type="submit" size="sm" disabled={busy}>{t("save")}</Button></div>
  </form>;
}

function Section({ icon, title, children, wide = false }: { icon: ReactNode; title: string; children: ReactNode; wide?: boolean }) {
  return <Card className={"form-card" + (wide ? " wide" : "")}><h2 className="form-heading">{icon}{title}</h2>{children}</Card>;
}

export function Settings({ ws, language }: { ws: Omit<Workspace, "active">; language: Language }) {
  const t = translate(language);
  const prefs = ws.business.preferences;
  const [editor, setEditor] = useState("");
  const select = (id: string) => () => setEditor(current => current === id ? "" : id);
  const dismiss = () => setEditor("");
  const methods = (current?: string) => [...new Set([...prefs.methods, ...(current ? [current] : [])])];
  const textField = (name: string, title: string, initial = "", required = true) =>
    <Field key={name} label={t(title)}><Input name={name} defaultValue={initial} maxLength={120} required={required} /></Field>;
  const checkField = (name: string, title: string, initial: boolean) =>
    <label className="check-line"><input name={name} type="checkbox" defaultChecked={initial} />{t(title)}</label>;
  const methodField = (name: string, title: string, current?: string) => <Field label={t(title)}>
    <select className="field-control" name={name} defaultValue={current ?? prefs.methods[0]}>{methods(current).map(m => <option key={m} value={m}>{t(m)}</option>)}</select>
  </Field>;
  return <>
    <PageTitle icon={<Settings2 size={24} />} title={t("settings")} />
    <div className="setting-grid">
      <Section icon={<UserRound size={18} />} title={t("profile")}>
        <EditForm action="profile" t={t} payload={data => ({ full_name: fieldValue(data, "full_name"), preferred_language: fieldValue(data, "preferred_language") })}>
          {textField("full_name", "name", ws.profile.full_name)}
          <Field label={t("language")}><select className="field-control" name="preferred_language" defaultValue={language}>
            {languages.map(l => <option key={l} value={l}>{languageNames[l]}</option>)}</select></Field>
        </EditForm>
      </Section>
      {ws.role === "owner" && <>
        <Section icon={<Building2 size={18} />} title={t("workspace")}>
          <EditForm action="business" t={t} payload={data => ({ name: fieldValue(data, "name"), timezone: fieldValue(data, "timezone"),
            default_sterilizer_id: fieldValue(data, "default_sterilizer_id") || null, preferences: prefs })}>
            {textField("name", "business", ws.business.name)}
            {textField("timezone", "timezone", ws.business.timezone)}
            <Field label={t("defaultDevice")}><select className="field-control" name="default_sterilizer_id" defaultValue={ws.business.default_sterilizer_id ?? ""}>
              <option value="">—</option>{ws.sterilizers.filter(s => s.is_active).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
          </EditForm>
        </Section>
        <Section icon={<Cpu size={18} />} title={t("devices")}>
          {ws.sterilizers.map(s => <div className="list-item" key={s.id}><span><strong>{s.name}</strong> · <bdi>{s.model}</bdi></span>
            <Button size="sm" variant="outline" onClick={select("device:" + s.id)}>{t("edit")}</Button></div>)}
          <Button variant="outline" size="sm" onClick={select("device:new")}><Plus size={16} />{t("add")}</Button>
          {editor.startsWith("device:") && (() => {
            const row = ws.sterilizers.find(s => editor === "device:" + s.id);
            return <EditForm key={editor} action="sterilizer" t={t} onDone={dismiss} payload={data => ({
              id: row?.id, name: fieldValue(data, "name"), manufacturer: fieldValue(data, "manufacturer"), model: fieldValue(data, "model"),
              serial_number: fieldValue(data, "serial_number"), default_method: fieldValue(data, "default_method"), is_active: checked(data, "is_active"),
            })}>
              <div className="form-grid">
                {textField("name", "itemName", row?.name)}{textField("manufacturer", "manufacturer", row?.manufacturer)}
                {textField("model", "model", row?.model)}{textField("serial_number", "serial", row?.serial_number)}
              </div>
              {methodField("default_method", "defaultMethod", row?.default_method)}
              {checkField("is_active", "enabled", row?.is_active ?? true)}
            </EditForm>;
          })()}
        </Section>
        <Section icon={<Scissors size={18} />} title={t("instruments")}>
          {ws.instruments.map(i => <div className="list-item" key={i.id}><span>{t(i.name)} · {i.default_quantity}</span>
            <Button size="sm" variant="outline" onClick={select("instrument:" + i.id)}>{t("edit")}</Button></div>)}
          <Button variant="outline" size="sm" onClick={select("instrument:new")}><Plus size={16} />{t("add")}</Button>
          {editor.startsWith("instrument:") && (() => {
            const row = ws.instruments.find(i => editor === "instrument:" + i.id);
            return <EditForm key={editor} action="instrument" t={t} onDone={dismiss} payload={data => ({
              id: row?.id, name: row && t(row.name) === fieldValue(data, "name") ? row.name : fieldValue(data, "name"),
              default_quantity: Number(fieldValue(data, "default_quantity")), is_active: checked(data, "is_active"),
            })}>
              {textField("name", "itemName", row ? t(row.name) : "")}
              <Field label={t("defaultQuantity")}><Input name="default_quantity" type="number" defaultValue={row?.default_quantity ?? 1} min={1} max={10000} required /></Field>
              {checkField("is_active", "enabled", row?.is_active ?? true)}
            </EditForm>;
          })()}
        </Section>
        <Section icon={<SlidersHorizontal size={18} />} title={t("programs")}>
          {ws.programs.map(p => <div className="list-item" key={p.id}><span>{p.name} · {ws.sterilizers.find(s => s.id === p.sterilizer_id)?.name}</span>
            <Button size="sm" variant="outline" onClick={select("program:" + p.id)}>{t("edit")}</Button></div>)}
          <Button variant="outline" size="sm" disabled={!ws.sterilizers.length} onClick={select("program:new")}><Plus size={16} />{t("add")}</Button>
          {editor.startsWith("program:") && (() => {
            const row = ws.programs.find(p => editor === "program:" + p.id);
            return <EditForm key={editor} action="program" t={t} onDone={dismiss} payload={data => ({
              id: row?.id, name: fieldValue(data, "name"), sterilizer_id: row?.sterilizer_id ?? fieldValue(data, "sterilizer_id"),
              method: fieldValue(data, "method"), target_temperature: numeric(data, "target_temperature"), target_pressure: numeric(data, "target_pressure"),
              pressure_unit: fieldValue(data, "pressure_unit"), expected_duration_seconds: numeric(data, "expected_duration_seconds") === null ?
                null : Math.round(Number(fieldValue(data, "expected_duration_seconds")) * 60),
              is_default: checked(data, "is_default"), is_active: checked(data, "is_active"),
            })}>
              {textField("name", "itemName", row?.name)}
              <Field label={t("device")}><select className="field-control" name="sterilizer_id" defaultValue={row?.sterilizer_id} disabled={Boolean(row)}>
                {ws.sterilizers.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
              {methodField("method", "method", row?.method)}
              <p className="target-note">{t("targets")}</p>
              <div className="form-grid">
                <Field label="°C"><Input name="target_temperature" type="number" step="any" defaultValue={row?.target_temperature ?? ""} /></Field>
                <Field label={t("actual_pressure")}><Input name="target_pressure" type="number" step="any" min={0} defaultValue={row?.target_pressure ?? ""} /></Field>
                {textField("pressure_unit", "pressure_unit", row?.pressure_unit ?? prefs.pressure_unit)}
                <Field label={t("duration") + " (" + t("minutes") + ")"}><Input name="expected_duration_seconds" type="number" step="any" min={0.02}
                  defaultValue={row?.expected_duration_seconds == null ? "" : Number((row.expected_duration_seconds / 60).toFixed(2))} /></Field>
              </div>
              {checkField("is_active", "enabled", row?.is_active ?? true)}{checkField("is_default", "defaultProgram", row?.is_default ?? false)}
            </EditForm>;
          })()}
        </Section>
        <Section icon={<FileBarChart2 size={18} />} title={t("reportLanguage")}>
          <EditForm action="business" t={t} payload={data => ({
            name: ws.business.name, timezone: ws.business.timezone,
            default_sterilizer_id: ws.sterilizers.find(s => s.is_active && s.id === ws.business.default_sterilizer_id)?.id ?? null,
            preferences: {
              methods: list(fieldValue(data, "methods")).map(m => prefs.methods.find(old => t(old) === m) ?? m),
              temperatures: list(fieldValue(data, "temperatures")).map(Number), pressures: list(fieldValue(data, "pressures")).map(Number),
              pressure_unit: fieldValue(data, "pressure_unit"), report_language: fieldValue(data, "report_language"),
            },
          })}>
            <Field label={t("methods")} hint={t("csvValues")}><Input required name="methods" defaultValue={prefs.methods.map(m => t(m)).join(", ")} /></Field>
            <div className="form-grid">
              <Field label={t("quickTemps")} hint={t("csvValues")}><Input name="temperatures" defaultValue={prefs.temperatures.join(", ")} /></Field>
              <Field label={t("quickPressure")} hint={t("csvValues")}><Input name="pressures" defaultValue={prefs.pressures.join(", ")} /></Field>
            </div>
            {textField("pressure_unit", "pressure_unit", prefs.pressure_unit)}
            <Field label={t("reportLanguage")}><select className="field-control" name="report_language" defaultValue={prefs.report_language}>
              <option value="all">{t("trilingual")}</option>{languages.map(l => <option key={l} value={l}>{languageNames[l]}</option>)}</select></Field>
          </EditForm>
        </Section>
      </>}
      <Section icon={<Download size={18} />} title={t("install")}>
        <p>{t("installIos")}</p><p>{t("installAndroid")}</p>
        <Button asChild variant="outline"><Link href="/reports">{t("reports")}</Link></Button>
        <form action={signOut} onSubmit={() => leaveDevice(ws.profile.id, ws.demo)}>
          <Button type="submit" variant="ghost"><LogOut size={17} />{t("logout")}</Button></form>
      </Section>
    </div>
  </>;
}
