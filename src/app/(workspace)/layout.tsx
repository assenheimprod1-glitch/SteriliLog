import { Shell } from "@/components/shell";
import { requireWorkspace } from "@/lib/data/read";
import { currentLanguage } from "@/lib/i18n-server";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ws = await requireWorkspace();
  const language = await currentLanguage(ws.profile.preferred_language);
  return <Shell ws={ws} language={language}>{children}</Shell>;
}
