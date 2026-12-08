import { type NextRequest, NextResponse } from "next/server";
import { cycleById, history, workspaceContext, workspaceDevices } from "@/lib/data/read";
import { readDemo } from "@/lib/data/demo";
import { noStore } from "@/lib/supabase/config";
import { dateBoundary, dateKey, dates, type Cycle } from "@/lib/domain";
import { currentLanguage } from "@/lib/i18n-server";
import { translate } from "@/lib/i18n";
import { dateSchema } from "@/lib/validation";
import { uuidPattern } from "@/lib/data/shared";
import { csv } from "@/lib/pdf/csv";
import { serverSupabase } from "@/lib/supabase/server";

export const runtime = "nodejs";

async function signatures(cycles: Cycle[], demo: boolean) {
  const rendered = new Map<string, string>();
  if (demo) {
    const state = await readDemo();
    for (const cycle of cycles) if (state.signatures[cycle.id]) rendered.set(cycle.id, state.signatures[cycle.id]);
    return rendered;
  }
  const rows = cycles.filter(c => c.signature_path);
  if (!rows.length) return rendered;
  const db = await serverSupabase();
  for (let i = 0; i < rows.length; i += 10) {
    await Promise.all(rows.slice(i, i + 10).map(async cycle => {
      if (!cycle.signature_path) return;
      const { data, error } = await db.storage.from("signatures").download(cycle.signature_path);
      if (error || !data) throw new Error("Signature download failed");
      rendered.set(cycle.id, "data:image/png;base64," + Buffer.from(await data.arrayBuffer()).toString("base64"));
    }));
  }
  return rendered;
}

export async function GET(request: NextRequest) {
  try {
    const ws = await workspaceContext();
    if (!ws) return NextResponse.json({ error: "unauthorized" }, { status: 401, headers: noStore });
    const query = request.nextUrl.searchParams;
    const pref = query.get("language");
    const language = pref === "all" || pref === "he" || pref === "en" || pref === "ru" ? pref : ws.business.preferences.report_language;
    const t = translate(await currentLanguage(ws.profile.preferred_language));
    const format = query.get("format") === "csv" ? "csv" : "pdf";
    const id = query.get("id");
    const zone = ws.business.timezone;
    const s = query.get("sterilizer");
    const device = s ? (await workspaceDevices(ws.business.id)).find(row => row.id === s) : undefined;
    const now = new Date();
    let period = dates(zone, query.get("period") ?? "today", now);
    let cycles: Cycle[];
    if (id) {
      if (!uuidPattern.test(id)) return NextResponse.json({ error: t("notFound") }, { status: 404, headers: noStore });
      const cycle = await cycleById(ws, id);
      if (!cycle) return NextResponse.json({ error: t("notFound") }, { status: 404, headers: noStore });
      cycles = [cycle];
      period = { from: dateKey(cycle.started_at, zone), to: dateKey(cycle.started_at, zone) };
    } else {
      if (query.get("period") === "custom") {
        const from = dateSchema.safeParse(query.get("from"));
        const to = dateSchema.safeParse(query.get("to"));
        if (!from.success || !to.success || from.data > to.data) return NextResponse.json({ error: t("required") }, { status: 400, headers: noStore });
        period = { from: from.data, to: to.data };
      }
      if (s && !device) return NextResponse.json({ error: t("notFound") }, { status: 404, headers: noStore });
      const filters = { from: dateBoundary(period.from, zone), to: dateBoundary(period.to, zone, true), sterilizer: device?.id };
      const first = await history(ws, filters, 250, 0);
      const limit = format === "pdf" ? 500 : 10000;
      if (first.total > limit) return NextResponse.json({ error: t("reportLimit") }, { status: 422, headers: noStore });
      cycles = first.cycles;
      for (let offset = 250; offset < first.total; offset += 250) cycles.push(...(await history(ws, filters, 250, offset)).cycles);
    }
    const filename = "SteriliLog-" + (id ? "cycle-" + cycles[0].cycle_number : period.from + "-" + period.to) + "." + format;
    const headers = { ...noStore, "Content-Disposition": 'attachment; filename="' + filename + '"' };
    if (format === "csv") return new Response(csv(ws.business, cycles, language), { headers: { ...headers, "Content-Type": "text/csv; charset=utf-8" } });
    const [{ makeReport }, signatureImages] = await Promise.all([import("@/lib/pdf/report"), signatures(cycles, ws.demo)]);
    const pdf = await makeReport({ business: ws.business, cycles, ...period, language, created: now.toISOString(),
      signatures: signatureImages, deviceLabel: device ? [device.name, device.model, device.serial_number].join(" · ") : undefined });
    return new Response(pdf, { headers: { ...headers, "Content-Type": "application/pdf" } });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Report unavailable" }, { status: 503, headers: noStore });
  }
}
