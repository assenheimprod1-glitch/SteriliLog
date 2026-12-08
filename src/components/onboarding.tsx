"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Plus, Scissors } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AuthFrame } from "@/components/auth-frame";
import { DirectionArrow, Feedback, Field } from "@/components/shared";
import { defaultMethods, defaultTimezone, instrumentPresets, languages, type Language, type Profile } from "@/lib/domain";
import { languageNames, locale, translate } from "@/lib/i18n";
import { onboardingSchema } from "@/lib/validation";
import { errorCode, send } from "@/lib/client";

export function Onboarding({ profile, initial }: { profile: Profile; initial: Language }) {
  const router = useRouter();
  const [language, setLanguage] = useState(initial);
  const [step, setStep] = useState(1);
  const [business, setBusiness] = useState("");
  const [name, setName] = useState(profile.full_name);
  const [device, setDevice] = useState({ name: "", manufacturer: "", model: "", serial_number: "", default_method: "steam", is_active: true });
  const [program, setProgram] = useState("");
  const [instruments, setInstruments] = useState<string[]>([]);
  const [custom, setCustom] = useState("");
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const t = translate(language);

  function toggle(item: string) {
    setInstruments(current => current.includes(item) ? current.filter(value => value !== item) : [...current, item]);
  }
  function addCustom() {
    if (custom.trim() && !instruments.includes(custom.trim())) setInstruments(current => [...current, custom.trim()]);
    setCustom("");
  }
  async function next(e: React.FormEvent) {
    e.preventDefault();
    setProblem("");
    if (step < 3) { setStep(step + 1); return; }
    const parsed = onboardingSchema.safeParse({ business, profile: { full_name: name, preferred_language: language },
      sterilizer: device, program, instruments: custom.trim() ? [...new Set([...instruments, custom.trim()])] : instruments, timezone: defaultTimezone });
    if (!parsed.success) { setProblem("required"); return; }
    setBusy(true);
    try { await send({ action: "onboard", payload: parsed.data }); router.replace("/dashboard"); router.refresh(); }
    catch (error) { setProblem(errorCode(error)); }
    finally { setBusy(false); }
  }

  return <AuthFrame language={language} onboarding>
      <h1>{t("setup")}</h1>
      <ol className="steps" aria-label={t("step", { step })}>
        {["profile", "device", "instruments"].map((label, index) => {
          const number = index + 1;
          return <li key={label} aria-current={step === number ? "step" : undefined} data-complete={step > number}>
            <span className="step-number" aria-hidden="true">{step > number ? <Check size={14} /> : number}</span>
            <span>{t(label)}</span>
          </li>;
        })}
      </ol>
      <form className="form-stack" onSubmit={next}>
        {step === 1 && <>
          <h2 className="form-heading">{t("setupBusiness")}</h2>
          <Field label={t("business")}><Input value={business} onChange={e => setBusiness(e.currentTarget.value)} required maxLength={120} /></Field>
          <Field label={t("name")}><Input value={name} onChange={e => setName(e.currentTarget.value)} required maxLength={120} /></Field>
          <Field label={t("language")}><select className="field-control" value={language} onChange={e => setLanguage(locale(e.currentTarget.value))}>
            {languages.map(l => <option value={l} key={l}>{languageNames[l]}</option>)}</select></Field>
        </>}
        {step === 2 && <>
          <h2 className="form-heading">{t("setupDevice")}</h2>
          <div className="form-grid">{([
            ["name", "itemName"], ["manufacturer", "manufacturer"], ["model", "model"], ["serial_number", "serial"],
          ] as const).map(([field, label]) => <Field label={t(label)} key={field}><Input required maxLength={120} value={device[field]}
            onChange={e => { const value = e.currentTarget.value; setDevice(old => ({ ...old, [field]: value })); }} /></Field>)}</div>
          <Field label={t("defaultMethod")}><select className="field-control" value={device.default_method} onChange={e => {
            const value = e.currentTarget.value; setDevice(old => ({ ...old, default_method: value }));
          }}>{defaultMethods.map(m => <option value={m} key={m}>{t(m)}</option>)}</select></Field>
          <Field label={t("defaultProgram") + " · " + t("optional")}><Input maxLength={120} value={program} onChange={e => setProgram(e.currentTarget.value)} /></Field>
        </>}
        {step === 3 && <>
          <h2 className="form-heading">{t("setupInstruments")}</h2>
          <div className="chips">{[...new Set([...instrumentPresets, ...instruments])].map(item => <Button key={item} variant={instruments.includes(item) ? "default" : "outline"}
            aria-pressed={instruments.includes(item)} onClick={() => toggle(item)}><Scissors size={15} />{t(item)}</Button>)}</div>
          <div className="history-search"><Input aria-label={t("customInstrument")} placeholder={t("customInstrument")} maxLength={120} value={custom}
            onChange={e => setCustom(e.currentTarget.value)} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); addCustom(); } }} />
            <Button variant="outline" onClick={addCustom}><Plus size={16} />{t("add")}</Button></div>
        </>}
        {problem && <Feedback error>{t(problem)}</Feedback>}
        <div className="form-actions">{step > 1 && <Button variant="ghost" onClick={() => setStep(step - 1)}>{t("back")}</Button>}
          <Button type="submit" disabled={busy} aria-busy={busy}>
            {t(busy ? "loading" : step === 3 ? "completeSetup" : "next")}
            {!busy && <DirectionArrow language={language} />}
          </Button></div>
      </form>
  </AuthFrame>;
}
