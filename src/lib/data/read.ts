import { cache } from "react";
import { redirect } from "next/navigation";
import { configured, demoMode } from "@/lib/supabase/config";
import { serverSupabase } from "@/lib/supabase/server";
import { dateBoundary, dateKey, defaultPreferences, runningCycleSummary, type Profile, type Business, type WorkspaceContext, type Cycle, type Correction, type RunningCycle } from "@/lib/domain";
import { preferencesSchema } from "@/lib/validation";
import { locale } from "@/lib/i18n";
import { demoHistory, readDemo } from "./demo";
import { AppError, countCycles, matchingInstrumentPresets, type Counts, type Filters, uuidPattern } from "./shared";

export function dataOrThrow<T>({ data, error }: { data: T; error: { message: string } | null }) {
  if (error) { console.error(error.message); throw new AppError("loadError", 503); }
  return data;
}

const demoState = cache(readDemo);
const session = cache(async () => {
  if (!configured) return null;
  const client = await serverSupabase();
  const { data } = await client.auth.getClaims();
  return data?.claims.sub ? { client, userId: data.claims.sub } : null;
});

export const identity = cache(async () => {
  if (demoMode) return { profile: (await demoState()).profile, client: null };
  const auth = await session();
  if (!auth) return null;
  const row = dataOrThrow(await auth.client.from("profiles").select("*").eq("id", auth.userId).single());
  if (!row) throw new AppError("loadError", 503);
  const profile: Profile = { ...row, preferred_language: locale(row.preferred_language) };
  return { client: auth.client, profile };
});

const cycleSelect = "*,cycle_instruments(*)";
export const runningCycleSelect = "id,sterilizer_id,cycle_number,started_at,sterilizer_name_snapshot";

export const workspaceContext = cache(async (): Promise<WorkspaceContext | null> => {
  if (demoMode) {
    const { profile, business, role } = await demoState();
    return { profile, business, role, demo: true };
  }
  const auth = await session();
  if (!auth) return null;
  const member = dataOrThrow(await auth.client.from("business_members").select("role,businesses(*),profiles(*)")
    .eq("user_id", auth.userId).order("created_at").order("id").limit(1).maybeSingle());
  const row = member?.businesses;
  const profile = member?.profiles;
  if (!member || !row || !profile) return null;
  const business: Business = { ...row, preferences: preferencesSchema.safeParse(row.preferences).data ?? defaultPreferences };
  return { profile: { ...profile, preferred_language: locale(profile.preferred_language) }, business, role: member.role, demo: false };
});

export async function requireWorkspaceContext() {
  const context = await workspaceContext();
  if (!context) redirect(await identity() ? "/onboarding" : "/login");
  return context;
}

export const workspaceDevices = cache(async (businessId: string) => {
  const db = (await session())?.client;
  return db ? dataOrThrow(await db.from("sterilizers").select("*").eq("business_id", businessId).order("created_at")) ?? [] :
    (await demoState()).sterilizers;
});

export const workspaceInstruments = cache(async (businessId: string) => {
  const db = (await session())?.client;
  return db ? dataOrThrow(await db.from("instrument_types").select("*").eq("business_id", businessId).order("sort_order").order("name")) ?? [] :
    (await demoState()).instruments;
});

export const workspaceRunningCycles = cache(async (businessId: string): Promise<RunningCycle[]> => {
  const db = (await session())?.client;
  if (db) return dataOrThrow(await db.from("sterilization_cycles")
    .select(runningCycleSelect)
    .eq("business_id", businessId).eq("status", "in_progress").order("started_at")) ?? [];
  return (await demoState()).cycles.filter(c => c.status === "in_progress")
    .map(runningCycleSummary)
    .sort((a, b) => a.started_at.localeCompare(b.started_at));
});

async function workspacePrograms(businessId: string) {
  const db = (await session())?.client;
  if (!db) return (await demoState()).programs;
  return dataOrThrow(await db.from("sterilization_programs").select("*,sterilizers!inner()")
    .eq("sterilizers.business_id", businessId).order("name")) ?? [];
}

export async function nextCycleNumbers(businessId: string) {
  const db = (await session())?.client;
  if (!db) {
    const next: Record<string, number> = {};
    for (const device of (await demoState()).sterilizers) if (device.is_active) next[device.id] = 1;
    for (const cycle of (await demoState()).cycles) {
      if (cycle.sterilizer_id in next) next[cycle.sterilizer_id] = Math.max(next[cycle.sterilizer_id], cycle.cycle_number + 1);
    }
    return next;
  }
  const rows = dataOrThrow(await db.from("sterilizers").select("id,sterilization_cycles(cycle_number)")
    .eq("business_id", businessId).eq("is_active", true)
    .order("cycle_number", { referencedTable: "sterilization_cycles", ascending: false })
    .limit(1, { referencedTable: "sterilization_cycles" })) ?? [];
  return Object.fromEntries(rows.map(row => [row.id, (row.sterilization_cycles[0]?.cycle_number ?? 0) + 1]));
}

export async function workspaceCatalog(context: WorkspaceContext) {
  const id = context.business.id;
  const [sterilizers, instruments, programs] = await Promise.all([
    workspaceDevices(id), workspaceInstruments(id), workspacePrograms(id),
  ]);
  return { sterilizers, instruments, programs };
}

export async function history(ws: WorkspaceContext, filters: Filters, limit: number, offset: number): Promise<{ cycles: Cycle[]; total: number }> {
  const db = (await session())?.client;
  if (!db) {
    const rows = demoHistory((await demoState()).cycles, filters);
    return { cycles: rows.slice(offset, offset + limit), total: rows.length };
  }
  return dataOrThrow(await db.rpc("cycle_history", {
    b: ws.business.id, from_time: filters.from, to_time: filters.to, s: filters.sterilizer, operator_name: filters.operator,
    result: filters.result, instrument: filters.instrument, wanted_status: filters.status, search: filters.q,
    page_size: limit, page_offset: offset, instrument_aliases: matchingInstrumentPresets(filters.q),
  })) as unknown as { cycles: Cycle[]; total: number };
}

export async function dashboardCounts(ws: WorkspaceContext) {
  const zone = ws.business.timezone;
  const day = dateKey(new Date(), zone);
  const from = dateBoundary(day, zone);
  const to = dateBoundary(day, zone, true);
  const db = (await session())?.client;
  return db ? dataOrThrow(await db.rpc("dashboard_counts", { b: ws.business.id, from_time: from, to_time: to })) as unknown as Counts :
    countCycles(demoHistory((await demoState()).cycles, { from, to }));
}

export async function operators(ws: WorkspaceContext) {
  const db = (await session())?.client;
  return db ? (dataOrThrow(await db.rpc("cycle_operators", { b: ws.business.id })) ?? []) :
    [...new Set((await demoState()).cycles.map(c => c.operator_name_snapshot))].sort();
}

export async function cycleById(ws: WorkspaceContext, id: string) {
  if (!uuidPattern.test(id)) return null;
  const db = (await session())?.client;
  if (!db) return (await demoState()).cycles.find(c => c.id === id) ?? null;
  return dataOrThrow(await db.from("sterilization_cycles").select(cycleSelect).eq("business_id", ws.business.id).eq("id", id).maybeSingle()) as unknown as Cycle | null;
}

export async function corrections(c: Cycle) {
  const db = (await session())?.client;
  if (!db) return (await demoState()).audit.filter(row => row.cycle_id === c.id && row.action === "correction");
  return (dataOrThrow(await db.from("cycle_audit_logs").select("*").eq("cycle_id", c.id).eq("action", "correction").order("created_at").order("id")) ?? []) as unknown as Correction[];
}

export async function signatureUrl(c: Cycle) {
  if (!c.signature_path) return null;
  const db = (await session())?.client;
  if (!db) return (await demoState()).signatures[c.id] ?? null;
  const { data } = await db.storage.from("signatures").createSignedUrl(c.signature_path, 120);
  return data?.signedUrl ?? null;
}
