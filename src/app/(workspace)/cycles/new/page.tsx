import { redirect } from "next/navigation";
import { NewCycle } from "@/components/cycles/new";
import { cycleById, history, requireWorkspace } from "@/lib/data/read";
import { type Query, value } from "@/lib/data/shared";
import { canOperate } from "@/lib/domain";
import { currentLanguage } from "@/lib/i18n-server";

export default async function NewPage({ searchParams }: { searchParams: Promise<Query> }) {
  const ws = await requireWorkspace();
  if (!canOperate(ws.role)) redirect("/dashboard");
  const requested = value(await searchParams, "repeat");
  const [language, latest, repeat, numbers] = await Promise.all([
    currentLanguage(ws.profile.preferred_language), history(ws, {}, 1, 0), requested ? cycleById(ws, requested) : null,
    Promise.all(ws.sterilizers.filter(s => s.is_active).map(async s => {
      const { cycles } = await history(ws, { sterilizer: s.id }, 1, 0);
      return [s.id, (cycles[0]?.cycle_number ?? 0) + 1] as const;
    })),
  ]);
  return <NewCycle ws={ws} language={language} last={latest.cycles[0] ?? null} repeat={repeat}
    now={new Date().toISOString()} nextNumbers={Object.fromEntries(numbers)} />;
}
