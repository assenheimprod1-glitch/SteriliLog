import { notFound } from "next/navigation";
import { CycleDetails } from "@/components/cycles/details";
import { corrections, cycleById, requireWorkspace, signatureUrl } from "@/lib/data/read";
import { type Query, value } from "@/lib/data/shared";
import { currentLanguage } from "@/lib/i18n-server";

export default async function DetailPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Query> }) {
  const ws = await requireWorkspace();
  const cycle = await cycleById(ws, (await params).id);
  if (!cycle) notFound();
  const [audit, signature, language, query] = await Promise.all([
    corrections(cycle), signatureUrl(cycle), currentLanguage(ws.profile.preferred_language), searchParams,
  ]);
  return <CycleDetails ws={ws} cycle={cycle} audit={audit} signature={signature} language={language} saved={value(query, "saved") === "1"} />;
}
