import { redirect } from "next/navigation";
import { Onboarding } from "@/components/onboarding";
import { identity, workspace } from "@/lib/data/read";
import { currentLanguage } from "@/lib/i18n-server";

export default async function SetupPage() {
  const user = await identity();
  if (!user) redirect("/login");
  if (await workspace()) redirect("/dashboard");
  return <Onboarding profile={user.profile} initial={await currentLanguage(user.profile.preferred_language)} />;
}
