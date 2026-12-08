import { notFound, redirect } from "next/navigation";
import { Results } from "@/components/cycles/results";
import { cycleById, requireWorkspace } from "@/lib/data/read";
import { currentLanguage } from "@/lib/i18n-server";
import { canOperate } from "@/lib/domain";

export default async function FinishPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ws = await requireWorkspace();
  const cycle = await cycleById(ws, id);
  if (!cycle) notFound();
  if (!canOperate(ws.role)) redirect("/cycles/" + id);
  if (cycle.status === "in_progress") redirect("/cycles/" + id + "/active");
  if (cycle.status !== "awaiting_results") redirect("/cycles/" + id);
  return <Results ws={ws} cycle={cycle} language={await currentLanguage(ws.profile.preferred_language)} />;
}
