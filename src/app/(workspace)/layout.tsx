import { Shell } from "@/components/shell";
import { requireWorkspaceContext, workspaceRunningCycles } from "@/lib/data/read";
import { currentLanguage } from "@/lib/i18n-server";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ws = await requireWorkspaceContext();
  const [language, active] = await Promise.all([currentLanguage(ws.profile.preferred_language), workspaceRunningCycles(ws.business.id)]);
  return <Shell key={ws.profile.id} ws={ws} active={active} language={language}>{children}</Shell>;
}
