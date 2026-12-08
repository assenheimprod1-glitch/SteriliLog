import { Reports } from "@/components/reports";
import { requireWorkspace } from "@/lib/data/read";
import { currentLanguage } from "@/lib/i18n-server";

export default async function ReportPage() {
  const ws = await requireWorkspace();
  return <Reports ws={ws} language={await currentLanguage(ws.profile.preferred_language)} now={new Date().toISOString()} />;
}
