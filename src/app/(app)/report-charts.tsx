import Link from "next/link";
import type { ReactNode } from "react";
import type { T } from "@/lib/i18n/core";
import { heatLevel, heatScale } from "@/lib/admin-dashboard";
import { XLabels, YAxis } from "./admin/analytics/charts";

export const summaryCls = "inline-flex min-h-11 cursor-pointer items-center font-semibold text-brand-700 underline";
export const linkCls = "inline-flex min-h-11 items-center font-semibold text-brand-700 underline";

/** One visual of the Records report: title, one-sentence lead, the chart, the numbers as a table, and a CSV link. */
export function ReportCard({
  id, title, sub, lead, children, table, csv, empty, filtered, clearHref, t, className = "",
}: {
  id: string; title: string; sub?: ReactNode; lead?: string; children?: ReactNode; table?: ReactNode;
  csv?: { href: string; name: string }; empty?: string; filtered?: boolean; clearHref: string; t: T; className?: string;
}) {
  return (
    <figure className={`card min-w-0 ${className}`} aria-labelledby={`${id}-title`}>
      <div className="border-b border-line px-4 py-3 sm:px-5">
        <h3 id={`${id}-title`} className="text-lg font-bold">{title}</h3>
        {sub && <p className="text-sm text-slate-600">{sub}</p>}
        {lead && !empty && <p id={`${id}-lead`} className="mt-1 font-semibold">{lead}</p>}
      </div>
      <div className="space-y-4 px-4 py-4 sm:px-5">
        {empty ? (
          <>
            <p className="text-slate-600">{empty}</p>
            {filtered && (
              <p className="text-sm">
                {t("Try a longer period or clear the filters.")}{" "}
                <Link prefetch={false} scroll={false} href={clearHref} className="font-semibold text-brand-700 underline">{t("Clear all filters")}</Link>
              </p>
            )}
          </>
        ) : (
          children
        )}
      </div>
      {(table || csv) && !empty && (
        <div className="flex flex-wrap items-start justify-between gap-x-4 border-t border-line px-4 py-1 sm:px-5">
          {table && (
            <details className="min-w-0 open:w-full">
              <summary className={summaryCls}>{t("Show the numbers")}</summary>
              <div tabIndex={0} role="region" aria-label={title} className="overflow-x-auto">{table}</div>
            </details>
          )}
          {csv && <a href={csv.href} download={csv.name} className={`${linkCls} no-print`}>{t("Download numbers (CSV, opens in Excel)")}</a>}
        </div>
      )}
    </figure>
  );
}

export interface LineSeries { label: string; values: number[]; color: 1 | 2 | 3; wash?: boolean }

/** Line chart with end labels, a crosshair line and one invisible hover/focus band per bucket (tips[i]). */
export function LineChart({
  id, series, labels, ticks, tips,
}: {
  id: string; series: LineSeries[]; labels: { index: number; text: string }[]; ticks: number[]; tips: string[];
}) {
  const top = ticks[ticks.length - 1] || 1;
  const n = series[0]?.values.length ?? 0;
  const x = (i: number) => (n <= 1 ? 50 : (i / (n - 1)) * 100);
  const y = (v: number) => 100 - (v / top) * 100;
  const w = n > 1 ? 100 / (n - 1) : 100;
  let prevTop = -100;
  const ends = series.map((s) => {
    const last = s.values[n - 1] ?? 0;
    let at = Math.min(92, Math.max(8, y(last)));
    if (Math.abs(at - prevTop) < 10) at = prevTop + 10 > 92 ? prevTop - 10 : prevTop + 10;
    prevTop = at;
    return { text: `${s.label} ${last}`, at };
  });
  return (
    <div className="grid grid-cols-[2.75rem_1fr_auto] gap-x-2">
      <div aria-hidden="true"><YAxis ticks={ticks} top={top} /></div>
      <div className="min-w-0">
        <svg data-chart role="img" aria-labelledby={`${id}-title ${id}-lead`} tabIndex={0} viewBox="0 0 100 100" preserveAspectRatio="none" className="h-[200px] w-full">
          {ticks.map((v) => (
            <line key={v} x1="0" x2="100" y1={y(v)} y2={y(v)} stroke="var(--color-line)" strokeWidth={1} vectorEffect="non-scaling-stroke" />
          ))}
          {series.map((s, i) => {
            const pts = s.values.map((v, j) => `${x(j)},${y(v)}`).join(" ");
            return (
              <g key={i}>
                {s.wash && <polygon points={`0,100 ${pts} 100,100`} fill="var(--color-chart-2)" fillOpacity={0.1} />}
                <polyline data-line={i + 1} points={pts} fill="none" stroke={`var(--color-chart-${s.color})`} strokeWidth={2} vectorEffect="non-scaling-stroke" />
              </g>
            );
          })}
          <line data-cross x1="-10" x2="-10" y1="0" y2="100" stroke="var(--color-slate-600)" strokeWidth={1} vectorEffect="non-scaling-stroke" visibility="hidden" />
          {tips.map((tp, i) => (
            <rect key={i} data-tip={tp} data-x={x(i)} x={x(i) - w / 2} y="0" width={w} height="100" fill="transparent" />
          ))}
        </svg>
        <div aria-hidden="true"><XLabels labels={labels} n={n} center={false} /></div>
      </div>
      <div aria-hidden="true" className="relative h-[200px] w-20">
        {ends.map((e, i) => (
          <span key={i} className="absolute left-0 -translate-y-1/2 whitespace-nowrap text-xs font-semibold text-ink" style={{ top: e.at + "%" }}>{e.text}</span>
        ))}
      </div>
    </div>
  );
}

export interface BarRow {
  key: string; label: string; value: ReactNode; parts: { n: number; cls: string }[];
  href?: string; tip: string; sr: string; selected?: boolean; dimmed?: boolean;
}

/** Ranked horizontal bars. A row with an href is a link (click to filter); the bar itself is decoration, the numbers are text. */
export function HBarList({ rows, max }: { rows: BarRow[]; max: number }) {
  return (
    <ol className="space-y-1">
      {rows.map((r) => {
        const inner = (
          <>
            <span className="flex items-baseline justify-between gap-x-4">
              <span className={`min-w-0 flex-1 font-semibold ${r.href ? "text-brand-700 underline underline-offset-4" : ""}`}>
                {r.label}
                <span className="sr-only">, {r.sr}</span>
              </span>
              <span className="shrink-0 text-sm tabular-nums">{r.value}</span>
            </span>
            <span aria-hidden="true" className="mt-1 flex h-4 w-full gap-[2px]">
              {r.parts.filter((p) => p.n > 0).map((p, i) => (
                <span key={i} data-mark={r.selected ? "sel" : ""} className={`block h-4 ${r.dimmed ? "bg-line" : p.cls}`} style={{ width: (max > 0 ? (p.n / max) * 100 : 0) + "%" }} />
              ))}
            </span>
          </>
        );
        return (
          <li key={r.key}>
            {r.href ? (
              <Link prefetch={false} scroll={false} href={r.href} data-tip={r.tip} aria-current={r.selected ? "true" : undefined} className="focus-inset block min-h-11 rounded py-1 no-underline hover:bg-brand-50">
                {inner}
              </Link>
            ) : (
              <div className="min-h-11 py-1">{inner}</div>
            )}
          </li>
        );
      })}
    </ol>
  );
}

const HEAT_BG = ["bg-heat-0", "bg-heat-1", "bg-heat-2", "bg-heat-3", "bg-heat-4"];

/** Day by hour heat map as a real table. Office hours (bands 1 to 12) are framed. */
export function HeatTable({
  grid, max, rows, dayNames, bandNames, corner, label,
}: {
  grid: number[][]; max: number; rows: "days" | "bands"; dayNames: string[]; bandNames: string[]; corner: string; label: string;
}) {
  const cell = (d: number, b: number) => {
    const n = grid[d][b];
    const lv = heatLevel(n, max);
    let frame = "";
    if (rows === "days") frame = b === 1 ? "border-l-2 border-l-slate-600" : b === 12 ? "border-r-2 border-r-slate-600" : "";
    else frame = b === 1 ? "border-t-2 border-t-slate-600" : b === 12 ? "border-b-2 border-b-slate-600" : "";
    return (
      <td key={rows === "days" ? b : d} className={`h-11 px-0.5 text-right tabular-nums ${HEAT_BG[lv]} ${lv >= 3 ? "text-white" : "text-brand-900"} ${frame}`}>{n}</td>
    );
  };
  const hd = "px-0.5 align-bottom text-xs font-semibold text-slate-600";
  return (
    <table aria-label={label} className="w-full table-fixed border-collapse text-xs">
      <thead>
        <tr>
          <th scope="col" className={rows === "days" ? "w-14" : "w-[4.75rem]"}><span className="sr-only">{corner}</span></th>
          {rows === "days"
            ? bandNames.map((b, i) => <th key={i} scope="col" className={hd}>{b}</th>)
            : dayNames.map((d, i) => <th key={i} scope="col" className={hd}>{d}</th>)}
        </tr>
      </thead>
      <tbody>
        {rows === "days"
          ? dayNames.map((d, di) => (
              <tr key={di}>
                <th scope="row" className="w-14 text-left font-semibold">{d}</th>
                {bandNames.map((_, b) => cell(di, b))}
              </tr>
            ))
          : bandNames.map((bn, b) => (
              <tr key={b}>
                <th scope="row" className="w-[4.75rem] text-left font-semibold">{bn}</th>
                {dayNames.map((_, d) => cell(d, b))}
              </tr>
            ))}
      </tbody>
    </table>
  );
}

export function HeatLegend({ max, t }: { max: number; t: T }) {
  return (
    <p className="flex flex-wrap items-center gap-2 text-sm">
      {t("Fewer")}
      {heatScale(max).map((s) => (
        <span key={s.level} className="inline-flex items-center gap-1">
          <span aria-hidden="true" className={`inline-block h-4 w-6 border border-line ${HEAT_BG[s.level]}`} />
          {s.from === s.to ? s.from : `${s.from}–${s.to}`}
        </span>
      ))}
      {t("More")}
    </p>
  );
}
