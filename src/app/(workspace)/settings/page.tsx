import { Settings } from "@/components/settings";
import { requireWorkspaceContext, workspaceCatalog } from "@/lib/data/read";
import { currentLanguage } from "@/lib/i18n-server";

export default async function SettingsPage() {
  const ws = await requireWorkspaceContext();
  const [catalog, language] = await Promise.all([workspaceCatalog(ws), currentLanguage(ws.profile.preferred_language)]);
  return <Settings ws={{ ...ws, ...catalog }} language={language} />;
}
