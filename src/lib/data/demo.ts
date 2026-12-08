import { cookies } from "next/headers";
import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync } from "node:fs";
import { join } from "node:path";
import { dateKey, dateBoundary, defaultPreferences, defaultTimezone, elapsedSeconds, runningCycleSummary, type Cycle, type Workspace, type Correction } from "@/lib/domain";
import { AppError, type Filters, matchingInstrumentPresets, uuidPattern } from "./shared";
import type { StartInput, FinishInput, CorrectionInput } from "@/lib/validation";
import { demoMode } from "@/lib/supabase/config";

type Demo = Workspace & {
  cycles: Cycle[]; audit: Correction[]; signatures: Record<string, string>; requests: Record<string, string>;
};

function createDemo(userId: string): Demo {
  const businessId = crypto.randomUUID();
  const sterilizerId = crypto.randomUUID();
  const now = Date.now();
  const today = dateKey(new Date(now), defaultTimezone);
  const base = Math.min(now, Date.parse(dateBoundary(today, defaultTimezone)) + 13 * 3600000);
  const instruments = ["manicure", "cuticle_nippers", "tweezers", "nail_scissors", "pedicure"].map((name, index) => ({
    id: crypto.randomUUID(), business_id: businessId, name, default_quantity: 1, is_active: true, sort_order: index,
  }));
  const profile = { id: userId, full_name: "נועה כהן", email: "demo@example.test", avatar_url: null, preferred_language: "he" as const };
  const business = { id: businessId, name: "סטודיו נועה", timezone: defaultTimezone, default_sterilizer_id: sterilizerId, preferences: defaultPreferences };
  const sterilizer = { id: sterilizerId, business_id: businessId, name: "אוטוקלב ראשי", manufacturer: "MELAG",
    model: "MELAG Vacuklav 31 B+", serial_number: "ML-2024-0815", default_method: "steam", is_active: true };
  const workspace: Demo = { profile, business, role: "owner", sterilizers: [sterilizer], instruments, programs: [], active: [], demo: true,
    cycles: [], audit: [], signatures: {}, requests: {} };
  const results = ["not_checked", "pass", "pass", "fail", "pass"] as const;
  workspace.cycles = results.map((result, index) => {
    const started = new Date(base - (index + 1) * 43 * 60000).toISOString();
    const duration = [1320, 1080, 1200, 1260, 1140][index];
    const cycle = createCycle(workspace, { request_id: crypto.randomUUID(), sterilizer_id: sterilizerId, method: "steam",
      program_id: null, notes: "", instruments: [{ id: instruments[index].id, quantity: 6 - index }] }, 28 - index, started);
    return { ...cycle, status: "completed", actual_duration_seconds: duration, actual_temperature: 134, actual_pressure: 2.1,
      pressure_unit: "bar", control_result: result, elapsed_seconds: duration, ended_at: new Date(Date.parse(started) + duration * 1000).toISOString(),
      faults: result === "fail" ? "indicator_failure" : "no_faults", issue_description: result === "fail" ? "תוצאת הבקרה דרשה בדיקה חוזרת." : "" };
  });
  return workspace;
}

async function demoFile() {
  if (!demoMode) throw new AppError("error", 403);
  const id = (await cookies()).get("sterililog-demo")?.value;
  if (!id || !uuidPattern.test(id)) throw new AppError("error", 401);
  const dir = join(process.cwd(), ".sterililog-demo");
  mkdirSync(dir, { recursive: true });
  return { id, path: join(dir, id + ".json") };
}

function persistedDemo(filePath: string) {
  // Demo state is created locally at runtime and never belongs in a deployment bundle.
  if (!existsSync(/* turbopackIgnore: true */ filePath)) return null;
  return JSON.parse(readFileSync(/* turbopackIgnore: true */ filePath, "utf8")) as Demo;
}

export async function updateDemo<T>(mutation: (state: Demo) => T): Promise<T> {
  const file = await demoFile();
  const state = persistedDemo(file.path) ?? createDemo(file.id);
  const data = mutation(state);
  const temp = file.path + "." + crypto.randomUUID() + ".tmp";
  writeFileSync(temp, JSON.stringify(state), { mode: 0o600 });
  renameSync(temp, file.path);
  return data;
}

export async function readDemo() {
  const file = await demoFile();
  return persistedDemo(file.path) ?? updateDemo(state => state);
}

function createCycle(state: Demo, p: StartInput, number: number, started: string): Cycle {
  const device = state.sterilizers.find(s => s.id === p.sterilizer_id && s.is_active);
  if (!device) throw new AppError("required", 400);
  const id = crypto.randomUUID();
  const program = state.programs.find(row => row.id === p.program_id && row.sterilizer_id === device.id && row.is_active && row.method === p.method);
  if (p.program_id && !program) throw new AppError("required", 400);
  return {
    id, business_id: state.business.id, sterilizer_id: device.id, operator_id: state.profile.id, cycle_number: number, device_cycle_number: null,
    operator_name_snapshot: state.profile.full_name, sterilizer_name_snapshot: device.name, sterilizer_model_snapshot: device.model,
    serial_number_snapshot: device.serial_number, program_id: program?.id ?? null, program_snapshot: program ?? null, sterilization_method: p.method,
    started_at: started, ended_at: null, elapsed_seconds: null, actual_duration_seconds: null, actual_temperature: null, actual_pressure: null,
    pressure_unit: null, control_result: null, status: "in_progress", notes: p.notes, result_notes: "", faults: null, issue_description: "",
    signature_path: null, signed_at: null, cancellation_reason: null, created_at: started, updated_at: started,
    cycle_instruments: p.instruments.map(row => {
      const item = state.instruments.find(i => i.id === row.id && i.is_active);
      if (!item) throw new AppError("required", 400);
      return { id: crypto.randomUUID(), cycle_id: id, instrument_type_id: item.id, instrument_name_snapshot: item.name, quantity: row.quantity };
    }),
  };
}
export function startDemo(p: StartInput) {
  return updateDemo(state => {
    const id = state.requests[p.request_id];
    if (id) {
      const existing = state.cycles.find(c => c.id === id && c.status === "in_progress");
      return { id, running: existing ? runningCycleSummary(existing) : null };
    }
    const sameDevice = state.cycles.filter(c => c.sterilizer_id === p.sterilizer_id);
    if (sameDevice.some(c => c.status === "in_progress")) throw new AppError("activeExists", 409);
    const number = Math.max(0, ...sameDevice.map(c => c.cycle_number)) + 1;
    const cycle = createCycle(state, p, number, new Date().toISOString());
    state.cycles.unshift(cycle);
    state.requests[p.request_id] = cycle.id;
    return { id: cycle.id, running: runningCycleSummary(cycle) };
  });
}

export function stopDemo(id: string, observed?: string, reason?: string) {
  return updateDemo(state => {
    const cycle = state.cycles.find(row => row.id === id);
    if (!cycle) throw new AppError("notFound", 404);
    if (reason && cycle.status === "cancelled" || !reason && ["awaiting_results", "completed"].includes(cycle.status)) return id;
    if (!["in_progress", "awaiting_results"].includes(cycle.status)) throw new AppError("error", 409);
    const end = cycle.ended_at ?? new Date(Math.max(Date.parse(cycle.started_at), Math.min(observed ? Date.parse(observed) : Date.now(), Date.now()))).toISOString();
    Object.assign(cycle, { status: reason ? "cancelled" : "awaiting_results", ended_at: end, elapsed_seconds: elapsedSeconds(cycle.started_at, Date.parse(end)),
      cancellation_reason: reason ?? null, updated_at: new Date().toISOString() });
    return id;
  });
}

export function resultsDemo(id: string, p: FinishInput | CorrectionInput) {
  return updateDemo(state => {
    const cycle = state.cycles.find(row => row.id === id);
    if (!cycle) throw new AppError("notFound", 404);
    if (state.requests[p.request_id] === id) return id;
    const fields = { actual_temperature: p.actual_temperature, actual_pressure: p.actual_pressure, pressure_unit: p.pressure_unit,
      actual_duration_seconds: p.actual_duration_seconds, control_result: p.control_result, faults: p.faults,
      issue_description: p.issue_description, result_notes: p.result_notes, device_cycle_number: p.device_cycle_number || null };
    const now = new Date().toISOString();
    if ("reason" in p) {
      if (cycle.status !== "completed") throw new AppError("error", 409);
      const previous = Object.fromEntries((Object.keys(fields) as (keyof typeof fields)[]).map(key => [key, cycle[key]]));
      if (Object.keys(fields).every(key => previous[key] === fields[key as keyof typeof fields])) throw new AppError("noChanges", 400);
      state.audit.push({ id: crypto.randomUUID(), cycle_id: id, user_id: state.profile.id, operator_name: state.profile.full_name,
        action: "correction", previous_values: previous, new_values: fields, reason: p.reason, created_at: now });
    } else {
      if (cycle.status !== "awaiting_results") throw new AppError("error", 409);
      state.signatures[id] = p.signature;
      Object.assign(cycle, { status: "completed", signed_at: now, signature_path: id });
    }
    Object.assign(cycle, fields, { updated_at: now });
    state.requests[p.request_id] = id;
    return id;
  });
}

export function demoHistory(cycles: Cycle[], f: Filters) {
  const matches: string[] = matchingInstrumentPresets(f.q);
  return [...cycles].sort((a, b) => b.started_at.localeCompare(a.started_at) || b.id.localeCompare(a.id)).filter(c =>
    (!f.from || c.started_at >= f.from) && (!f.to || c.started_at < f.to) && (!f.sterilizer || c.sterilizer_id === f.sterilizer) &&
    (!f.operator || c.operator_name_snapshot === f.operator) && (!f.result || c.control_result === f.result) &&
    (!f.status || c.status === f.status) && (!f.instrument || c.cycle_instruments.some(i => i.instrument_type_id === f.instrument)) &&
    (!f.q || [c.cycle_number, c.device_cycle_number, c.sterilizer_name_snapshot, c.operator_name_snapshot, c.notes, c.result_notes,
      ...c.cycle_instruments.map(i => i.instrument_name_snapshot)].join(" ").toLowerCase().includes(f.q.toLowerCase()) ||
      c.cycle_instruments.some(i => matches.includes(i.instrument_name_snapshot))));
}
