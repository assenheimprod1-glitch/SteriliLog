import { dateBoundary, dates, instrumentPresets, languages, type Cycle, type Result, type Status } from "@/lib/domain";
import { translate } from "@/lib/i18n";
import { dateSchema } from "@/lib/validation";

export type Query = Record<string, string | string[] | undefined>;
export type Filters = { from?: string; to?: string; sterilizer?: string; operator?: string; result?: Result; instrument?: string; status?: Status; q?: string };
export type Counts = { total: number; completed: number; pass: number; fail: number; pending: number };
export const pageSize = 15;
export const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function matchingInstrumentPresets(search?: string) {
  if (!search) return [];
  return instrumentPresets.filter(key => languages.some(language => translate(language)(key).toLowerCase().includes(search.toLowerCase())));
}

export function value(query: Query, key: string) {
  const val = query[key];
  return typeof val === "string" ? val : undefined;
}

export function getFilters(query: Query, zone: string): Filters {
  const period = value(query, "period");
  const range = period && ["today", "week", "last30", "month"].includes(period) ? dates(zone, period) :
    period === "custom" ? { from: value(query, "from"), to: value(query, "to") } : {};
  const from = dateSchema.safeParse(range.from);
  const to = dateSchema.safeParse(range.to);
  const result = value(query, "result");
  const status = value(query, "status");
  const sterilizer = value(query, "sterilizer");
  const instrument = value(query, "instrument");
  return {
    from: from.success ? dateBoundary(from.data, zone) : undefined,
    to: to.success ? dateBoundary(to.data, zone, true) : undefined,
    sterilizer: sterilizer && uuidPattern.test(sterilizer) ? sterilizer : undefined,
    operator: value(query, "operator")?.slice(0, 120) || undefined,
    result: result === "pass" || result === "fail" || result === "not_checked" ? result : undefined,
    instrument: instrument && uuidPattern.test(instrument) ? instrument : undefined,
    status: status === "in_progress" || status === "awaiting_results" || status === "completed" || status === "cancelled" ? status : undefined,
    q: value(query, "q")?.trim().slice(0, 120) || undefined,
  };
}

export function countCycles(cycles: Cycle[]): Counts {
  return {
    total: cycles.length,
    completed: cycles.filter(c => c.status === "completed").length,
    pass: cycles.filter(c => c.status === "completed" && c.control_result === "pass").length,
    fail: cycles.filter(c => c.status === "completed" && c.control_result === "fail").length,
    pending: cycles.filter(c => c.status === "awaiting_results" || c.status === "completed" && c.control_result === "not_checked").length,
  };
}

export class AppError extends Error {
  constructor(public code: string, public status: number) { super(code); }
}
