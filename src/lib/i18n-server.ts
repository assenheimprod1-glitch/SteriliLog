import { cookies } from "next/headers";
import type { Language } from "./domain";
import { locale } from "./i18n";

export async function currentLanguage(fallback?: Language) {
  return locale((await cookies()).get("sterililog-language")?.value ?? fallback);
}
