import { clock, dateKey, displayStatus, formatDate, type Cycle, type Language, type Business } from "../domain";
import { translate } from "../i18n";

const columns = [
  "business", "cycle", "date", "started", "ended", "operator", "device", "model", "serial", "instruments",
  "method", "program", "device_cycle_number", "elapsed", "actual_temperature", "actual_pressure", "pressure_unit",
  "actual_duration_seconds", "control_result", "status", "faults", "issue_description", "notes", "result_notes", "cancelReason",
];

function cell(value: string | number | null) {
  const string = String(value ?? "");
  const safe = typeof value === "string" && /^[\s\uFEFF]*[=+\-@\t\r\n]/.test(string) ? "'" + string : string;
  return '"' + safe.replaceAll('"', '""') + '"';
}

export function csv(business: Business, cycles: Cycle[], language: Language | "all") {
  const locales: Language[] = language === "all" ? ["he", "en", "ru"] : [language];
  const lang = locales[0];
  const t = translate(lang);
  const zone = business.timezone;
  const moment = (value: string | null) => value && formatDate(value, lang, zone, { dateStyle: "short", timeStyle: "long" });
  const rows = [columns.map(key => locales.map(l => translate(l)(key)).join(" / "))];
  const values = cycles.map(c => [
    business.name, c.cycle_number, dateKey(c.started_at, zone), moment(c.started_at), moment(c.ended_at), c.operator_name_snapshot,
    c.sterilizer_name_snapshot, c.sterilizer_model_snapshot, c.serial_number_snapshot,
    c.cycle_instruments.map(i => t(i.instrument_name_snapshot) + " × " + i.quantity).join(" · "),
    t(c.sterilization_method), c.program_snapshot?.name ?? null, c.device_cycle_number, c.elapsed_seconds === null ? null : clock(c.elapsed_seconds),
    c.actual_temperature, c.actual_pressure, c.pressure_unit, c.actual_duration_seconds === null ? null : clock(c.actual_duration_seconds),
    c.control_result ? t(c.control_result) : null, t(displayStatus(c)), c.faults ? t(c.faults) : null,
    c.issue_description, c.notes, c.result_notes, c.cancellation_reason,
  ]);
  return "\uFEFF" + [...rows, ...values].map(row => row.map(cell).join(",")).join("\r\n") + "\r\n";
}
