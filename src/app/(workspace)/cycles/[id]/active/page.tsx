import { notFound, redirect } from "next/navigation";
import { ActiveCycle } from "@/components/cycles/active";
import { cycleById, requireWorkspaceContext } from "@/lib/data/read";
import { currentLanguage } from "@/lib/i18n-server";
import { canOperate } from "@/lib/domain";

export default async function ActivePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ws = await requireWorkspaceContext();
  const [cycle, language] = await Promise.all([cycleById(ws, id), currentLanguage(ws.profile.preferred_language)]);
  if (!cycle) notFound();
  if (cycle.status === "awaiting_results" && canOperate(ws.role)) redirect("/cycles/" + id + "/finish");
  if (cycle.status !== "in_progress") redirect("/cycles/" + id);
  return <ActiveCycle ws={ws} cycle={cycle} language={language} now={new Date().toISOString()} />;
}
