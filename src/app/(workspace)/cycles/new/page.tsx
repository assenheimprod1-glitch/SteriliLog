import { redirect } from "next/navigation";
import { NewCycle } from "@/components/cycles/new";
import { cycleById, history, nextCycleNumbers, requireWorkspaceContext, workspaceCatalog, workspaceRunningCycles } from "@/lib/data/read";
import { type Query, value } from "@/lib/data/shared";
import { canOperate } from "@/lib/domain";
import { currentLanguage } from "@/lib/i18n-server";

export default async function NewPage({ searchParams }: { searchParams: Promise<Query> }) {
  const context = await requireWorkspaceContext();
  if (!canOperate(context.role)) redirect("/dashboard");
  const requested = value(await searchParams, "repeat");
  const last = history(context, {}, 1, 0).then(({ cycles }) => cycles[0] ?? null).catch(() => null);
  const numbers = nextCycleNumbers(context.business.id).catch(() => ({}));
  const [catalog, active, language, repeat] = await Promise.all([
    workspaceCatalog(context), workspaceRunningCycles(context.business.id),
    currentLanguage(context.profile.preferred_language), requested ? cycleById(context, requested) : null,
  ]);
  return <NewCycle ws={{ ...context, ...catalog, active }} language={language} last={last} repeat={repeat}
    now={new Date().toISOString()} nextNumbers={numbers} />;
}
