import Link from "next/link";
import { Sparkline } from "@/app/(app)/admin/analytics/charts";

export type StatItem = { label: string; value: number | string; href?: string; alert?: boolean; hint?: string; hintAlert?: boolean; spark?: number[]; trend?: { text: string; worse: boolean } };

/** One row of summary numbers: label above, big number below. A label is a link only when `href` is given. */
export function StatStrip({ items, label }: { items: StatItem[]; label: string }) {
  const n = items.length;
  return (
    <section aria-label={label} className={`grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line ${n === 3 ? "md:grid-cols-3" : "md:grid-cols-4"}`}>
      {items.map((s, i) => {
        const span = n === 3 && i === 2 ? "col-span-2 md:col-span-1" : "";
        const num = <span className={`block text-3xl font-bold tabular-nums ${s.alert ? "text-red-700" : "text-brand-900"}`}>{s.value}</span>;
        const value = s.spark ? <span className="mt-1 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">{num}<Sparkline values={s.spark} /></span> : num;
        const trend = s.trend && <span className={`mt-1 block text-sm ${s.trend.worse ? "font-semibold text-amber-800" : "text-slate-600"}`}>{s.trend.text}</span>;
        return s.href ? (
          <Link prefetch={false} key={s.label} href={s.href} className={`focus-inset block bg-white px-4 py-3 no-underline hover:bg-brand-50 sm:px-5 sm:py-4 ${span}`}>
            <span className="text-sm font-semibold text-brand-700 underline underline-offset-4">{s.label}</span>
            {value}
            {trend}
            {s.hint && <span className={`mt-1 block text-xs ${s.hintAlert ? "font-semibold text-red-700" : "text-slate-600"}`}>{s.hint}</span>}
          </Link>
        ) : (
          <div key={s.label} className={`bg-white px-4 py-3 sm:px-5 sm:py-4 ${span}`}>
            <span className="block text-sm font-semibold text-slate-600">{s.label}</span>
            {value}
            {trend}
            {s.hint && <span className={`mt-1 block text-xs ${s.hintAlert ? "font-semibold text-red-700" : "text-slate-600"}`}>{s.hint}</span>}
          </div>
        );
      })}
    </section>
  );
}
