import type { Metadata } from "next";
import "./globals.css";
import { getLang } from "@/lib/i18n/server";
import { getDisplay } from "@/lib/prefs-server";
import { LangProvider } from "@/lib/i18n/client";
import { NavProgress } from "@/components/nav-progress";
import { Suspense } from "react";

export const metadata: Metadata = {
  title: { default: "Baguio RMS", template: "%s · Baguio RMS" },
  description: "Records Management System demo: register, route, track, search and report on city government documents.",
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const [lang, display] = await Promise.all([getLang(), getDisplay()]);
  return (
    <html lang={lang} data-text={display.text === "large" ? "large" : undefined} data-contrast={display.contrast ?? undefined}>
      <body className="antialiased">
        <Suspense fallback={null}>
          <NavProgress />
        </Suspense>
        <LangProvider lang={lang}>{children}</LangProvider>
      </body>
    </html>
  );
}
