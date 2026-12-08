import { ContentLoading } from "@/components/loading";
import { currentLanguage } from "@/lib/i18n-server";

export default async function Loading() {
  return <main className="content"><ContentLoading language={await currentLanguage()} page /></main>;
}
