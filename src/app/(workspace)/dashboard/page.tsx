import { Dashboard } from "@/components/dashboard";
import { dashboardCounts, history, requireWorkspaceContext, workspaceDevices, workspaceRunningCycles } from "@/lib/data/read";
import { currentLanguage } from "@/lib/i18n-server";

export default async function DashboardPage() {
  const ws = await requireWorkspaceContext();
  const summary = dashboardCounts(ws);
  const recent = history(ws, {}, 3, 0);
  const [language, sterilizers, active] = await Promise.all([
    currentLanguage(ws.profile.preferred_language), workspaceDevices(ws.business.id), workspaceRunningCycles(ws.business.id),
  ]);
  return <Dashboard ws={{ ...ws, sterilizers, active }} language={language} now={new Date().toISOString()} summary={summary} recent={recent} />;
}
