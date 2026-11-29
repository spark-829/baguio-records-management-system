"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useT } from "@/lib/i18n/client";

/** Side list of the My settings pages (wide screens only; phones use the back link on each page). */
export function AccountNav({ items }: { items: { href: string; label: string }[] }) {
  const t = useT();
  const pathname = usePathname();
  return (
    <nav aria-label={t("My settings")} className="hidden lg:block">
      <ul className="border-l border-line">
        {items.map((i) => {
          const on = pathname === i.href;
          return (
            <li key={i.href}>
              <Link
                prefetch={false}
                href={i.href}
                aria-current={on ? "page" : undefined}
                className={`-ml-px flex min-h-11 items-center border-l-2 px-3 no-underline ${on ? "border-brand-700 font-semibold text-ink" : "border-transparent text-slate-700 hover:text-ink"}`}
              >
                {i.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
