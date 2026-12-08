import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import { identity, runningCycleSelect, workspaceContext, workspaceDevices, workspaceInstruments } from "@/lib/data/read";
import { startDemo, stopDemo, resultsDemo, updateDemo } from "@/lib/data/demo";
import { AppError } from "@/lib/data/shared";
import { noStore } from "@/lib/supabase/config";
import { serverSupabase } from "@/lib/supabase/server";
import { canOperate } from "@/lib/domain";
import {
  businessSchema, cancelSchema, correctionSchema, finishSchema, instrumentSchema, onboardingSchema,
  profileSchema, programSchema, startSchema, sterilizerSchema,
} from "@/lib/validation";

const actions = z.discriminatedUnion("action", [
  z.object({ action: z.literal("onboard"), payload: onboardingSchema }),
  z.object({ action: z.literal("start"), payload: startSchema }),
  z.object({ action: z.literal("stop"), id: z.uuid(), payload: z.object({ observed_end: z.iso.datetime().optional() }) }),
  z.object({ action: z.literal("cancel"), id: z.uuid(), payload: cancelSchema }),
  z.object({ action: z.literal("finish"), id: z.uuid(), payload: finishSchema }),
  z.object({ action: z.literal("correct"), id: z.uuid(), payload: correctionSchema }),
  z.object({ action: z.literal("profile"), payload: profileSchema }),
  z.object({ action: z.literal("business"), payload: businessSchema }),
  z.object({ action: z.literal("sterilizer"), payload: sterilizerSchema }),
  z.object({ action: z.literal("instrument"), payload: instrumentSchema }),
  z.object({ action: z.literal("program"), payload: programSchema }),
]);
type Action = z.infer<typeof actions>;

function result<T>({ data, error }: { data: T; error: { code: string; message: string } | null }) {
  if (!error) return data;
  if (error.message === "active_exists") throw new AppError("activeExists", 409);
  if (error.message === "no_changes") throw new AppError("noChanges", 400);
  if (error.code === "P0002") throw new AppError("notFound", 404);
  if (error.code === "42501") throw new AppError("error", 403);
  if (error.code === "23514" || error.code === "23505") throw new AppError("required", 400);
  console.error(error.message);
  throw new AppError("error", 503);
}

async function mutation(input: Action, expectedActor: string | null) {
  if (input.action === "onboard") {
    const auth = await identity();
    if (!auth || expectedActor && auth.profile.id !== expectedActor) throw new AppError("error", 401);
    if (!auth.client) throw new AppError("error", 403);
    const id = result(await auth.client.rpc("setup_workspace", { p: input.payload }));
    (await cookies()).set("sterililog-language", input.payload.profile.preferred_language, { path: "/", sameSite: "lax", maxAge: 31536000 });
    return id;
  }
  const ws = await workspaceContext();
  if (!ws) throw new AppError("error", (await identity()) ? 403 : 401);
  const { profile } = ws;
  if (expectedActor && profile.id !== expectedActor) throw new AppError("error", 401);
  const db = ws.demo ? null : await serverSupabase();
  if (input.action === "profile") {
    if (db) result(await db.from("profiles").update(input.payload).eq("id", profile.id));
    else await updateDemo(state => Object.assign(state.profile, input.payload));
    (await cookies()).set("sterililog-language", input.payload.preferred_language, { path: "/", sameSite: "lax", maxAge: 31536000 });
    return profile.id;
  }
  const business = ws.business.id;
  switch (input.action) {
    case "start":
    case "stop":
    case "cancel":
    case "finish":
    case "correct":
      if (!canOperate(ws.role)) throw new AppError("error", 403);
      break;
    default:
      if (ws.role !== "owner") throw new AppError("error", 403);
  }
  switch (input.action) {
    case "start": {
      if (!db) return startDemo(input.payload);
      const id = result(await db.rpc("start_cycle", { p: input.payload }));
      if (!id) throw new AppError("error", 503);
      const { data: running, error } = await db.from("sterilization_cycles").select(runningCycleSelect)
        .eq("id", id).eq("business_id", business).eq("status", "in_progress").maybeSingle().retry(false);
      if (error) console.error(error.message);
      // The write has committed even if the timer snapshot could not be read.
      return { id, running };
    }
    case "stop":
      return db ? result(await db.rpc("stop_cycle", { i: input.id, observed_end: input.payload.observed_end })) :
        stopDemo(input.id, input.payload.observed_end);
    case "cancel":
      return db ? result(await db.rpc("stop_cycle", { i: input.id, cancellation: input.payload.reason })) :
        stopDemo(input.id, undefined, input.payload.reason);
    case "correct":
      return db ? result(await db.rpc("record_results", { i: input.id, p: input.payload, correction: true })) : resultsDemo(input.id, input.payload);
    case "finish": {
      const { signature, ...fields } = input.payload;
      const png = Buffer.from(signature.split(",")[1], "base64");
      if (png.length > 262144 || png.length < 64 || png.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a") {
        throw new AppError("signatureRequired", 400);
      }
      if (!db) return resultsDemo(input.id, input.payload);
      const cycle = result(await db.from("sterilization_cycles").select("status").eq("id", input.id).eq("business_id", business).maybeSingle());
      if (!cycle) throw new AppError("notFound", 404);
      if (cycle.status === "awaiting_results") {
        const path = [business, input.id, profile.id, fields.request_id + ".png"].join("/");
        const { error } = await db.storage.from("signatures").upload(path, png, { contentType: "image/png", upsert: false });
        if (error) {
          // A previous attempt may have uploaded the same immutable object before losing its connection.
          const retry = await db.rpc("record_results", { i: input.id, p: fields });
          if (!retry.error) return retry.data;
          if (retry.error.message !== "signature_required") return result(retry);
          throw new AppError("error", 503);
        }
      }
      return result(await db.rpc("record_results", { i: input.id, p: fields }));
    }
    case "business":
      if (input.payload.default_sterilizer_id && !(await workspaceDevices(business)).some(s => s.id === input.payload.default_sterilizer_id && s.is_active)) throw new AppError("required", 400);
      if (db) result(await db.from("businesses").update(input.payload).eq("id", business));
      else await updateDemo(state => Object.assign(state.business, input.payload));
      return business;
    case "sterilizer": {
      const { id, ...fields } = input.payload;
      if (id && !(await workspaceDevices(business)).some(s => s.id === id)) throw new AppError("notFound", 404);
      if (!db) return updateDemo(state => {
        const existing = state.sterilizers.find(s => s.id === id);
        if (existing) return Object.assign(existing, fields).id;
        const row = { ...fields, id: crypto.randomUUID(), business_id: business };
        state.sterilizers.push(row);
        return row.id;
      });
      if (id) return result(await db.from("sterilizers").update(fields).eq("business_id", business).eq("id", id).select("id").single())?.id;
      return result(await db.from("sterilizers").insert({ ...fields, business_id: business }).select("id").single())?.id;
    }
    case "instrument": {
      const { id, ...fields } = input.payload;
      if (id && !(await workspaceInstruments(business)).some(i => i.id === id)) throw new AppError("notFound", 404);
      if (!db) return updateDemo(state => {
        const existing = state.instruments.find(i => i.id === id);
        if (existing) return Object.assign(existing, fields).id;
        const row = { ...fields, id: crypto.randomUUID(), business_id: business, sort_order: state.instruments.length };
        state.instruments.push(row);
        return row.id;
      });
      if (id) return result(await db.from("instrument_types").update(fields).eq("business_id", business).eq("id", id).select("id").single())?.id;
      return result(await db.from("instrument_types").insert({ ...fields, business_id: business }).select("id").single())?.id;
    }
    case "program": {
      const { id, ...fields } = input.payload;
      if (!(await workspaceDevices(business)).some(s => s.id === fields.sterilizer_id)) throw new AppError("notFound", 404);
      if (db) return result(await db.rpc("save_program", { p: input.payload }));
      return updateDemo(state => {
        if (fields.is_active && fields.is_default) state.programs.forEach(row => {
          if (row.sterilizer_id === fields.sterilizer_id) row.is_default = false;
        });
        const existing = state.programs.find(p => p.id === id && p.sterilizer_id === fields.sterilizer_id);
        if (id && !existing) throw new AppError("notFound", 404);
        if (existing) return Object.assign(existing, fields).id;
        const row = { ...fields, id: crypto.randomUUID() };
        state.programs.push(row);
        return row.id;
      });
    }
  }
}

export async function POST(request: NextRequest) {
  try {
    const origin = request.headers.get("origin");
    const productionOrigin = process.env.NEXT_PUBLIC_APP_URL ? new URL(process.env.NEXT_PUBLIC_APP_URL).origin : null;
    const sameHost = origin && new URL(origin).host === request.headers.get("host") &&
      new URL(origin).protocol === request.nextUrl.protocol;
    if (origin && origin !== request.nextUrl.origin && origin !== productionOrigin && !sameHost) throw new AppError("error", 403);
    if (!request.headers.get("content-type")?.startsWith("application/json")) throw new AppError("required", 415);
    const body = await request.text();
    if (body.length > 400000) throw new AppError("required", 413);
    const input = actions.safeParse(JSON.parse(body));
    if (!input.success) throw new AppError("required", 400);
    const receipt = await mutation(input.data, request.headers.get("x-sterililog-actor"));
    return NextResponse.json(typeof receipt === "object" && receipt !== null ? receipt : { id: receipt }, { headers: noStore });
  } catch (error) {
    const failure = error instanceof AppError ? error : new AppError("error", error instanceof SyntaxError ? 400 : 503);
    if (!(error instanceof AppError || error instanceof SyntaxError)) console.error(error);
    return NextResponse.json({ error: failure.code }, { status: failure.status, headers: noStore });
  }
}
