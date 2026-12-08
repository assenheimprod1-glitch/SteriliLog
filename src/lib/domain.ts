import { TZDate } from "@date-fns/tz";

export const languages = ["he", "en", "ru"] as const;
export type Language = typeof languages[number];
export type Role = "owner" | "operator" | "viewer";
export type Status = "in_progress" | "awaiting_results" | "completed" | "cancelled";
export type Result = "pass" | "fail" | "not_checked";
export const defaultTimezone = "Asia/Jerusalem";
export const defaultMethods = ["steam", "dry_heat", "other"] as const;
export const faultOptions = ["no_faults", "interrupted", "temperature_issue", "pressure_issue", "indicator_failure", "device_error", "other"] as const;
export const instrumentPresets = ["nail_scissors", "cuticle_nippers", "tweezers", "manicure", "pedicure", "metal", "other"] as const;

export interface Preferences {
  methods: string[]; temperatures: number[]; pressures: number[]; pressure_unit: string; report_language: Language | "all";
}
export const defaultPreferences: Preferences = {
  methods: [...defaultMethods], temperatures: [121, 132, 134], pressures: [1, 1.5, 2, 2.1], pressure_unit: "bar", report_language: "all",
};
export interface Profile { id: string; full_name: string; email: string; avatar_url: string | null; preferred_language: Language }
export interface Business { id: string; name: string; timezone: string; default_sterilizer_id: string | null; preferences: Preferences }
export interface Sterilizer {
  id: string; business_id: string; name: string; manufacturer: string; model: string; serial_number: string;
  default_method: string; is_active: boolean;
}
export interface InstrumentType { id: string; business_id: string; name: string; is_active: boolean; default_quantity: number; sort_order: number }
export interface Program {
  id: string; sterilizer_id: string; name: string; method: string; target_temperature: number | null;
  target_pressure: number | null; pressure_unit: string; expected_duration_seconds: number | null; is_default: boolean; is_active: boolean;
}
export interface CycleInstrument { id: string; cycle_id: string; instrument_type_id: string; instrument_name_snapshot: string; quantity: number }
export interface Cycle {
  id: string; business_id: string; sterilizer_id: string; operator_id: string; cycle_number: number; device_cycle_number: string | null;
  operator_name_snapshot: string; sterilizer_name_snapshot: string; sterilizer_model_snapshot: string; serial_number_snapshot: string;
  program_id: string | null; program_snapshot: Program | null; sterilization_method: string;
  started_at: string; ended_at: string | null; elapsed_seconds: number | null; actual_duration_seconds: number | null;
  actual_temperature: number | null; actual_pressure: number | null; pressure_unit: string | null; control_result: Result | null;
  status: Status; notes: string; result_notes: string; faults: string | null; issue_description: string; signature_path: string | null;
  signed_at: string | null; cancellation_reason: string | null; created_at: string; updated_at: string;
  cycle_instruments: CycleInstrument[];
}
export interface Correction {
  id: string; cycle_id: string; user_id: string; operator_name: string; action: string;
  previous_values: Record<string, string | number | null>; new_values: Record<string, string | number | null>;
  reason: string; created_at: string;
}
export type RunningCycle = Pick<Cycle, "id" | "sterilizer_id" | "cycle_number" | "started_at" | "sterilizer_name_snapshot">;
export function runningCycleSummary({ id, sterilizer_id, cycle_number, started_at, sterilizer_name_snapshot }: RunningCycle): RunningCycle {
  return { id, sterilizer_id, cycle_number, started_at, sterilizer_name_snapshot };
}
export interface WorkspaceContext {
  profile: Profile; business: Business; role: Role; demo: boolean;
}
export interface Workspace extends WorkspaceContext {
  sterilizers: Sterilizer[]; instruments: InstrumentType[]; programs: Program[]; active: RunningCycle[];
}
export const canOperate = (role: Role) => role !== "viewer";
export const selectedSterilizer = ({ business, sterilizers }: Pick<Workspace, "business" | "sterilizers">) =>
  sterilizers.find(row => row.is_active && row.id === business.default_sterilizer_id) ?? sterilizers.find(row => row.is_active);

export function elapsedSeconds(start: string, end = Date.now()) {
  return Math.max(0, Math.floor((end - Date.parse(start)) / 1000));
}
export function clock(seconds: number) {
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60].map(value => String(value).padStart(2, "0")).join(":");
}
export function dateKey(value: Date | string, timezone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" })
    .formatToParts(new Date(value));
  return ["year", "month", "day"].map(key => parts.find(part => part.type === key)?.value).join("-");
}
export function dates(timezone: string, period: string, now = new Date()): { from: string; to: string } {
  const to = dateKey(now, timezone);
  const [year, month, day] = to.split("-").map(Number);
  const count = period === "week" ? 6 : period === "last30" ? 29 : 0;
  const start = new TZDate(year, month - 1, period === "month" ? 1 : day - count, timezone);
  return { from: dateKey(start, timezone), to };
}
export function dateBoundary(key: string, zone: string, nextDay = false) {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(new TZDate(year, month - 1, day + Number(nextDay), zone).getTime()).toISOString();
}
export function formatDate(value: string | Date, language: Language, timeZone: string, options: Intl.DateTimeFormatOptions = { dateStyle: "medium" }) {
  return new Intl.DateTimeFormat(language, { timeZone, ...options }).format(new Date(value));
}
export function displayStatus(cycle: Pick<Cycle, "control_result" | "status">) {
  if (cycle.status !== "completed") return cycle.status;
  return cycle.control_result ?? "not_checked";
}
