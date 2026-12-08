import Image from "next/image";
import type { ReactNode } from "react";
import type { Language } from "@/lib/domain";
import { Brand } from "./shared";

export function AuthFrame({ children, language, onboarding = false }: {
  children: ReactNode;
  language: Language;
  onboarding?: boolean;
}) {
  return <main className="auth-page" lang={language} dir={language === "he" ? "rtl" : "ltr"}>
    <div className={onboarding ? "auth-layout auth-onboarding" : "auth-layout"}>
      <section className="auth-card">
        <Brand full />
        {children}
      </section>
      <div className="auth-art" aria-hidden="true">
        <Image src="/images/autoclave-studio.webp" alt="" fill unoptimized loading="eager" sizes="(max-width: 760px) 92vw, 46vw" />
      </div>
    </div>
  </main>;
}
