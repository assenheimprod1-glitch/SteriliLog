import { notFound, redirect } from "next/navigation";
import { Results } from "@/components/cycles/results";
import { cycleById, requireWorkspaceContext } from "@/lib/data/read";
import { currentLanguage } from "@/lib/i18n-server";
import { canOperate } from "@/lib/domain";

export default async function FinishPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ws = await requireWorkspaceContext();
  if (!canOperate(ws.role)) redirect("/cycles/" + id);
  const [cycle, language] = await Promise.all([cycleById(ws, id), currentLanguage(ws.profile.preferred_language)]);
  if (!cycle) notFound();
  if (cycle.status === "in_progress") redirect("/cycles/" + id + "/active");
  if (cycle.status !== "awaiting_results") redirect("/cycles/" + id);
  return <Results ws={ws} cycle={cycle} language={language} />;
}
