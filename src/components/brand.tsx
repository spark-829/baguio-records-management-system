"use client";

import Link from "next/link";
import { useT } from "@/lib/i18n/client";

/*
 * Original mark for the demo: a filed document with a gold dog-ear fold and a
 * Benguet pine cut out of the page (three tiers that also read as register
 * lines). currentColor + gold accent. Not the City seal or any official emblem.
 */
export function PineMark({ className = "h-10 w-10 text-gold-100" }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true" focusable="false">
      <path fill="currentColor" fillRule="evenodd"
        d="M10.5 3H22.5V9.5A3.5 3.5 0 0 0 26 13H33V33.5A3.5 3.5 0 0 1 29.5 37H10.5A3.5 3.5 0 0 1 7 33.5V6.5A3.5 3.5 0 0 1 10.5 3ZM20 10 24 15H16ZM17 17H23L26.5 22H13.5ZM15.5 24H24.5L29 29.5H21.5V33H18.5V29.5H11Z" />
      <path className="fill-gold-500" d="M24 3 33 12H27A3 3 0 0 1 24 9Z" />
    </svg>
  );
}

/**
 * Logo and name, set like the baguio.gov.ph header: a large mark, then two lines split by a thin white rule
 * (there "Republic of the Philippines" / "City Government of Baguio"; here our own name, never the City's).
 * Phones show the name only, so the header row still fits the buttons at 375px.
 */
export function BrandLockup({ sub = true }: { sub?: boolean }) {
  const t = useT();
  return (
    <span className="flex min-w-0 items-center gap-3">
      <PineMark className="h-14 w-14 shrink-0 text-gold-100 sm:h-[4.5rem] sm:w-[4.5rem]" />
      <span className="flex min-w-0 flex-col items-start gap-1 leading-tight">
        <span className="text-base font-semibold text-white sm:text-lg">{t("Baguio RMS")}</span>
        {sub && (
          <>
            <span aria-hidden="true" className="brand-sub hidden h-px w-full bg-white sm:block" />
            <span className="brand-sub hidden text-base text-white sm:block">{t("Records Management System")}</span>
          </>
        )}
      </span>
    </span>
  );
}

export function SiteFooter({ className = "mt-10", help = false }: { className?: string; help?: boolean }) {
  const t = useT();
  return (
    <footer className={`no-print ${className} border-t-4 border-gold-500 bg-brand-900 text-brand-100`}>
      <div className="on-dark mx-auto flex max-w-7xl flex-col gap-3 px-4 py-6 text-sm sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-center gap-3">
          <PineMark className="h-9 w-9 shrink-0 text-gold-100" />
          <div className="leading-snug">
            <div className="font-semibold text-white">Baguio RMS</div>
            <div>{t("Records Management System")}</div>
            {help && (
              <Link prefetch={false} href="/help" className="tap-link font-semibold text-white underline">{t("Help")}</Link>
            )}
          </div>
        </div>
        <p className="max-w-xl leading-relaxed sm:text-right">
          <strong className="font-semibold text-white">{t("Demo system — not an official City Government of Baguio service.")}</strong>{" "}
          {t("All names and records shown are fictional.")}{" "}
          <a href="/developer" className="tap-link font-semibold text-white underline">{t("About the developer")}</a>
          <span className="mt-1 block text-xs text-brand-100">{t("© 2026 Vicson Yaris. All rights reserved.")}</span>
        </p>
      </div>
    </footer>
  );
}
