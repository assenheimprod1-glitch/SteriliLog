import { Settings } from "@/components/settings";
import { requireWorkspace } from "@/lib/data/read";
import { currentLanguage } from "@/lib/i18n-server";

export default async function SettingsPage() {
  const ws = await requireWorkspace();
  return <Settings ws={ws} language={await currentLanguage(ws.profile.preferred_language)} />;
}
