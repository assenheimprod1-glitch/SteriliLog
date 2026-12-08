import { cache } from "react";
import { redirect } from "next/navigation";
import { configured, demoMode } from "@/lib/supabase/config";
import { serverSupabase } from "@/lib/supabase/server";
import { dateBoundary, dateKey, defaultPreferences, type Profile, type Business, type Workspace, type Cycle, type Correction } from "@/lib/domain";
import { preferencesSchema } from "@/lib/validation";
import { locale } from "@/lib/i18n";
import { demoHistory, readDemo } from "./demo";
import { AppError, countCycles, matchingInstrumentPresets, type Counts, type Filters, uuidPattern } from "./shared";

export function dataOrThrow<T>({ data, error }: { data: T; error: { message: string } | null }) {
  if (error) { console.error(error.message); throw new AppError("loadError", 503); }
  return data;
}

export const identity = cache(async () => {
  if (demoMode) return { profile: (await readDemo()).profile, client: null };
  if (!configured) return null;
  const client = await serverSupabase();
  const { data } = await client.auth.getClaims();
  if (!data?.claims.sub) return null;
  const row = dataOrThrow(await client.from("profiles").select("*").eq("id", data.claims.sub).single());
  if (!row) throw new AppError("loadError", 503);
  const profile: Profile = { ...row, preferred_language: locale(row.preferred_language) };
  return { client, profile };
});

const cycleSelect = "*,cycle_instruments(*)";

export const workspace = cache(async (): Promise<Workspace | null> => {
  if (demoMode) {
    const { profile, business, role, sterilizers, instruments, programs, cycles } = await readDemo();
    return { profile, business, role, sterilizers, instruments, programs, active: cycles.filter(c => c.status === "in_progress"), demo: true };
  }
  const auth = await identity();
  if (!auth?.client) return null;
  const db = auth.client;
  const member = dataOrThrow(await db.from("business_members").select("business_id,role")
    .eq("user_id", auth.profile.id).order("created_at").order("id").limit(1).maybeSingle());
  if (!member) return null;
  const id = member.business_id;
  const [businessRow, devices, instruments, active] = await Promise.all([
    db.from("businesses").select("*").eq("id", id).single(),
    db.from("sterilizers").select("*").eq("business_id", id).order("created_at"),
    db.from("instrument_types").select("*").eq("business_id", id).order("sort_order").order("name"),
    db.from("sterilization_cycles").select(cycleSelect).eq("business_id", id).eq("status", "in_progress").order("started_at"),
  ]);
  const row = dataOrThrow(businessRow);
  if (!row) return null;
  const business: Business = { ...row, preferences: preferencesSchema.safeParse(row.preferences).data ?? defaultPreferences };
  const sterilizers = dataOrThrow(devices) ?? [];
  const programs = sterilizers.length ? dataOrThrow(await db.from("sterilization_programs").select("*").in("sterilizer_id", sterilizers.map(d => d.id)).order("name")) : [];
  return { profile: auth.profile, business, role: member.role, sterilizers, instruments: dataOrThrow(instruments) ?? [],
    programs: programs ?? [], active: (dataOrThrow(active) ?? []) as unknown as Cycle[], demo: false };
});

export async function requireWorkspace() {
  const auth = await identity();
  if (!auth) redirect("/login");
  const data = await workspace();
  if (!data) redirect("/onboarding");
  return data;
}

export async function history(ws: Workspace, filters: Filters, limit: number, offset: number): Promise<{ cycles: Cycle[]; total: number }> {
  const db = (await identity())?.client;
  if (!db) {
    const rows = demoHistory((await readDemo()).cycles, filters);
    return { cycles: rows.slice(offset, offset + limit), total: rows.length };
  }
  return dataOrThrow(await db.rpc("cycle_history", {
    b: ws.business.id, from_time: filters.from, to_time: filters.to, s: filters.sterilizer, operator_name: filters.operator,
    result: filters.result, instrument: filters.instrument, wanted_status: filters.status, search: filters.q,
    page_size: limit, page_offset: offset, instrument_aliases: matchingInstrumentPresets(filters.q),
  })) as unknown as { cycles: Cycle[]; total: number };
}

export async function dashboard(ws: Workspace) {
  const zone = ws.business.timezone;
  const day = dateKey(new Date(), zone);
  const from = dateBoundary(day, zone);
  const to = dateBoundary(day, zone, true);
  const db = (await identity())?.client;
  const counts = db ? db.rpc("dashboard_counts", { b: ws.business.id, from_time: from, to_time: to }).then(data => dataOrThrow(data) as unknown as Counts) :
    readDemo().then(state => countCycles(demoHistory(state.cycles, { from, to })));
  const [recent, stats] = await Promise.all([history(ws, {}, 3, 0), counts]);
  return { cycles: recent.cycles, stats };
}

export async function operators(ws: Workspace) {
  const db = (await identity())?.client;
  return db ? (dataOrThrow(await db.rpc("cycle_operators", { b: ws.business.id })) ?? []) :
    [...new Set((await readDemo()).cycles.map(c => c.operator_name_snapshot))].sort();
}

export async function cycleById(ws: Workspace, id: string) {
  if (!uuidPattern.test(id)) return null;
  const db = (await identity())?.client;
  if (!db) return (await readDemo()).cycles.find(c => c.id === id) ?? null;
  return dataOrThrow(await db.from("sterilization_cycles").select(cycleSelect).eq("business_id", ws.business.id).eq("id", id).maybeSingle()) as unknown as Cycle | null;
}

export async function corrections(c: Cycle) {
  const db = (await identity())?.client;
  if (!db) return (await readDemo()).audit.filter(row => row.cycle_id === c.id && row.action === "correction");
  return (dataOrThrow(await db.from("cycle_audit_logs").select("*").eq("cycle_id", c.id).eq("action", "correction").order("created_at").order("id")) ?? []) as unknown as Correction[];
}

export async function signatureUrl(c: Cycle) {
  if (!c.signature_path) return null;
  const db = (await identity())?.client;
  if (!db) return (await readDemo()).signatures[c.id] ?? null;
  const { data } = await db.storage.from("signatures").createSignedUrl(c.signature_path, 120);
  return data?.signedUrl ?? null;
}
