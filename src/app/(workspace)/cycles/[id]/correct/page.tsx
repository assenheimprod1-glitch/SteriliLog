import { notFound, redirect } from "next/navigation";
import { Results } from "@/components/cycles/results";
import { cycleById, requireWorkspace } from "@/lib/data/read";
import { currentLanguage } from "@/lib/i18n-server";
import { canOperate } from "@/lib/domain";

export default async function CorrectionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ws = await requireWorkspace();
  const cycle = await cycleById(ws, id);
  if (!cycle) notFound();
  if (!canOperate(ws.role) || cycle.status !== "completed") redirect("/cycles/" + id);
  return <Results ws={ws} cycle={cycle} language={await currentLanguage(ws.profile.preferred_language)} correction />;
}
