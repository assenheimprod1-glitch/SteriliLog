import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CycleAttachments, CycleDetails } from "@/components/cycles/details";
import { ContentLoading } from "@/components/loading";
import { corrections, cycleById, requireWorkspaceContext, signatureUrl } from "@/lib/data/read";
import { type Query, value } from "@/lib/data/shared";
import { currentLanguage } from "@/lib/i18n-server";
import type { Cycle, Language } from "@/lib/domain";

async function Attachments({ cycle, language, zone }: { cycle: Cycle; language: Language; zone: string }) {
  const [audit, signature] = await Promise.all([corrections(cycle), signatureUrl(cycle)]);
  return <CycleAttachments cycle={cycle} audit={audit} signature={signature} language={language} zone={zone} />;
}

export default async function DetailPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Query> }) {
  const [ws, { id }, query] = await Promise.all([requireWorkspaceContext(), params, searchParams]);
  const [cycle, language] = await Promise.all([cycleById(ws, id), currentLanguage(ws.profile.preferred_language)]);
  if (!cycle) notFound();
  return <CycleDetails ws={ws} cycle={cycle} language={language} saved={value(query, "saved") === "1"}>
    <Suspense fallback={<ContentLoading language={language} />}>
      <Attachments cycle={cycle} language={language} zone={ws.business.timezone} />
    </Suspense>
  </CycleDetails>;
}
