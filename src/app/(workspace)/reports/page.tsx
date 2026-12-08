import { Reports } from "@/components/reports";
import { requireWorkspaceContext, workspaceDevices } from "@/lib/data/read";
import { currentLanguage } from "@/lib/i18n-server";

export default async function ReportPage() {
  const ws = await requireWorkspaceContext();
  const [language, sterilizers] = await Promise.all([currentLanguage(ws.profile.preferred_language), workspaceDevices(ws.business.id)]);
  return <Reports ws={{ ...ws, sterilizers }} language={language} now={new Date().toISOString()} />;
}
