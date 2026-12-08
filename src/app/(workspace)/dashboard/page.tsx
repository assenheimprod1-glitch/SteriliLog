import { Dashboard } from "@/components/dashboard";
import { dashboard, requireWorkspace } from "@/lib/data/read";
import { currentLanguage } from "@/lib/i18n-server";

export default async function DashboardPage() {
  const ws = await requireWorkspace();
  const [language, data] = await Promise.all([currentLanguage(ws.profile.preferred_language), dashboard(ws)]);
  return <Dashboard ws={ws} language={language} now={new Date().toISOString()} {...data} />;
}
