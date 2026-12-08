import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import "@fontsource/heebo/hebrew-400.css";
import "@fontsource/heebo/hebrew-500.css";
import "@fontsource/heebo/hebrew-600.css";
import "@fontsource/heebo/hebrew-700.css";
import "@fontsource/heebo/hebrew-800.css";
import "@fontsource/manrope/latin-400.css";
import "@fontsource/manrope/latin-500.css";
import "@fontsource/manrope/latin-600.css";
import "@fontsource/manrope/latin-700.css";
import "@fontsource/manrope/latin-800.css";
import "@fontsource-variable/golos-text";
import { locale } from "@/lib/i18n";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "SteriliLog — יומן בקרה לעיקור", template: "%s · SteriliLog" },
  description: "Sterilization cycle documentation for small practices and salons.",
  applicationName: "SteriliLog", manifest: "/manifest.webmanifest",
  icons: {
    icon: { url: "/favicon.ico", type: "image/x-icon", sizes: "16x16 32x32 48x48" },
    apple: { url: "/icons/apple-touch-icon.png", sizes: "180x180" },
  },
  appleWebApp: { capable: true, title: "SteriliLog", statusBarStyle: "default" },
};
export const viewport: Viewport = { themeColor: "#064B46", viewportFit: "cover", width: "device-width", initialScale: 1 };

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const language = locale((await cookies()).get("sterililog-language")?.value);
  return <html lang={language} dir={language === "he" ? "rtl" : "ltr"}><body>{children}</body></html>;
}
