import Link from "next/link";
import Form from "next/form";
import { dateLocale, type Lang, type T } from "@/lib/i18n/core";
import { fmtDate } from "@/lib/labels";
import { labelIndexes, niceTicks, pct, pileText } from "@/lib/flow-analytics";
import {
  RANGES, STAGES, STAGE_LABEL, TX_REPORT_LABEL, bandLabel, csvHref, csvName, foldOffices, heatGrid, heatSummary, onTimeKpi, rangeNoun,
  officeLead, rankTx, recordsHref, reportHref, trendText, txLead,
} from "@/lib/admin-dashboard";
import type { AdminReport, Better, ReportParams, TxFilter } from "@/lib/admin-dashboard";
import { StatStrip, type StatItem } from "@/components/stat-strip";
import { TabNav } from "@/components/tab-nav";
import { ChartTips, ReportPending } from "./report-client";
import { HBarList, HeatLegend, HeatTable, LineChart, ReportCard, linkCls, type BarRow } from "./report-charts";

const th = "px-3 py-2 font-semibold";
const thR = `${th} text-right`;
const tdR = "px-3 py-2 text-right tabular-nums";
const rowTh = "px-3 py-2 text-left font-normal whitespace-nowrap";

function DataTable({ head, children }: { head: { text: string; num?: boolean }[]; children: React.ReactNode }) {
  return (
    <table className="w-full text-sm">
      <thead className="bg-slate-50 text-left text-slate-600">
        <tr>{head.map((h, i) => <th key={i} scope="col" className={h.num ? thR : th}>{h.text}</th>)}</tr>
      </thead>
      <tbody className="divide-y divide-line">{children}</tbody>
    </table>
  );
}

/** The filtered "Records report" of the admin Dashboard: 4 KPIs and 6 visuals. Counts only; every figure is also text or a table. */
export async function RecordsReport({ params, report, lang, t }: { params: ReportParams; report: AdminReport; lang: Lang; t: T }) {
  const f = report.filter;
  const k = report.kpi;
  const filtered = !!(f.office || f.tx);
  const base: ReportParams = { range: report.days, office: f.office?.code ?? null, tx: f.tx };
  const clearHref = reportHref(base, { office: null, tx: null });
  const per = rangeNoun(report.days);
  const fd = (d: string) => fmtDate(d, lang);
  const shortFmt = new Intl.DateTimeFormat(
    dateLocale(lang),
    report.grain === "month" ? { month: "short", year: "numeric", timeZone: "UTC" } : { month: "short", day: "numeric", timeZone: "UTC" },
  );
  const short = (iso: string) => shortFmt.format(new Date(iso + "T00:00:00Z"));
  const dayName = (dow: number, style: "short" | "long") =>
    new Intl.DateTimeFormat(dateLocale(lang), { weekday: style, timeZone: "UTC" }).format(new Date(Date.UTC(2024, 0, dow)));
  const csv = (chart: string, header: string[], rows: unknown[][]) => ({
    href: csvHref(header, rows),
    name: csvName(chart, report.days, f.office?.code ?? null, report.today),
  });
  const cardProps = { filtered, clearHref, t };
  const periodText = t("{start} to {end}, compared with {pstart} to {pend}", {
    start: fd(report.period.from), end: fd(report.period.to), pstart: fd(report.prev.from), pend: fd(report.prev.to),
  });
  const seeHref = recordsHref({ from: report.period.from, to: report.period.to, office: f.office?.code, tx: f.tx });
  const series = report.series;
  const grainHead = report.grain === "day" ? "Day" : report.grain === "week" ? "Week of" : "Month";

  // KPIs
  const hasPrev = k.prevLogged + k.prevFinished > 0;
  const tr = (v: number, p: number, better: Better, against?: "previous" | "start") => {
    const r = trendText(v, hasPrev || against === "start" ? p : null, better, against);
    return { text: t(r.key, { ...r.vars, period: t(per) }), worse: r.tone === "worse" };
  };
  const o = onTimeKpi(k);
  let onTimeTile: StatItem;
  if (o.enough) {
    const r = trendText(o.pct ?? 0, o.prevPct, "higher", "previous", "%");
    onTimeTile = {
      label: t("Finished on time"), value: `${o.pct}%`,
      trend: { text: t(r.key, { ...r.vars, period: t(per) }), worse: r.tone === "worse" },
      hint: t("{n} of {m} with a due date", { n: k.onTime, m: k.withDue }),
    };
  } else {
    onTimeTile = { label: t("Finished on time"), value: "—", hint: t("Too few with a due date to tell") };
  }
  const kpis: StatItem[] = [
    {
      label: t("Records logged"), value: k.logged, trend: tr(k.logged, k.prevLogged, "neutral"), spark: series.map((p) => p.logged),
      hint: t("Today so far: {n}", { n: k.todayLogged }), href: seeHref ?? undefined,
    },
    { label: t("Records finished"), value: k.finished, trend: tr(k.finished, k.prevFinished, "higher"), spark: series.map((p) => p.finished) },
    {
      label: t("Open now"), value: k.openNow, trend: tr(k.openNow, k.openStart, "lower", "start"), spark: series.map((p) => p.openEnd),
      hint: t("{n} past their due date", { n: k.openLateNow }), hintAlert: k.openLateNow > 0,
      href: recordsHref({ office: f.office?.code, tx: f.tx, open: true }) ?? undefined,
    },
    onTimeTile,
  ];

  // V1 and V2
  const keepTicks = niceTicks(Math.max(0, ...series.flatMap((p) => [p.logged, p.finished])));
  const openTicks = niceTicks(Math.max(0, ...series.map((p) => p.openEnd), k.openStart));
  const xl = labelIndexes(series.length, 4).map((i) => ({ index: i, text: short(series[i].start) }));
  const xlOpen = labelIndexes(series.length, 3).map((i) => ({ index: i, text: short(series[i].start) }));
  const pile = pileText(k.logged, k.finished);
  const endOpen = series.at(-1)?.openEnd ?? 0;

  // V3
  const { top, other } = foldOffices(report.offices);
  const lead3 = officeLead(report.offices);
  const openMax = Math.max(0, ...top.map((x) => x.open), other?.open ?? 0);
  const officeRows: BarRow[] = top.map((x) => {
    const selected = f.office?.code === x.code;
    const sentence = t("{n} open, {late} late.", { n: x.open, late: x.openLate });
    return {
      key: x.code, label: x.name,
      value: <>{x.open}{x.openLate > 0 && <> · <span className="font-semibold text-red-700">{t("{n} late", { n: x.openLate })}</span></>}</>,
      parts: [{ n: x.open - x.openLate, cls: "bg-chart-2" }, { n: x.openLate, cls: "bg-red-700" }],
      href: reportHref(base, { office: selected ? null : x.code }),
      tip: `${x.name}: ${sentence}`,
      sr: `${sentence} ${t(selected ? "Show all again." : "Show only this office.")}`,
      selected, dimmed: !!f.office && !selected,
    };
  });
  if (other) {
    officeRows.push({
      key: "other", label: t("Other ({n} offices)", { n: other.count }),
      value: <>{other.open}{other.openLate > 0 && <> · <span className="font-semibold text-red-700">{t("{n} late", { n: other.openLate })}</span></>}</>,
      parts: [{ n: other.open - other.openLate, cls: "bg-chart-2" }, { n: other.openLate, cls: "bg-red-700" }],
      tip: "", sr: t("{n} open, {late} late.", { n: other.open, late: other.openLate }), dimmed: !!f.office,
    });
  }
  const officeTable = report.offices.filter((x) => x.open + x.logged + x.finished > 0).sort((a, b) => b.open - a.open || a.name.localeCompare(b.name));

  // V4
  const ranked = rankTx(report.byTx);
  const txTotal = ranked.reduce((a, r) => a + r.logged, 0);
  const lead4 = txLead(report.byTx);
  const trType = (v: Record<string, string | number>) => ({
    ...v,
    ...(typeof v.type === "string" ? { type: t(v.type) } : {}),
    ...(typeof v.type2 === "string" ? { type2: t(v.type2) } : {}),
  });
  const txRows: BarRow[] = ranked.map((r) => {
    const label = t(TX_REPORT_LABEL[r.tx]);
    const selected = f.tx === r.tx;
    const sentence = t("{n} logged, {p} of all.", { n: r.logged, p: (r.share ?? 0) + "%" });
    return {
      key: r.tx, label, value: `${r.logged} · ${r.share ?? 0}%`,
      parts: [{ n: r.logged, cls: r.tx === "none" ? "bg-chart-other" : "bg-chart-1" }],
      href: reportHref(base, { tx: selected ? null : r.tx }),
      tip: `${label}: ${sentence}`,
      sr: `${sentence} ${t(selected ? "Show all again." : "Show only this type.")}`,
      selected, dimmed: !!f.tx && !selected,
    };
  });

  // V5
  const loggedN = report.funnel[0]?.reached ?? 0;
  const finishedShare = pct(report.funnel[4]?.reached ?? 0, loggedN) ?? 0;
  const stageRows: BarRow[] = report.funnel.map((s) => {
    const label = t(STAGE_LABEL[s.stage]);
    const value = t("{n} · {p} of logged", { n: s.reached, p: (pct(s.reached, loggedN) ?? 0) + "%" });
    return { key: s.stage, label, value, parts: [{ n: s.reached, cls: "bg-chart-1" }], tip: `${label}: ${value}`, sr: value };
  });

  // V6
  const grid = heatGrid(report.heat.cells);
  const { busiest, ties, outside } = heatSummary(grid);
  const bandNames = Array.from({ length: 14 }, (_, b) => { const l = bandLabel(b); return t(l.key, l.vars); });
  const shortDays = Array.from({ length: 7 }, (_, d) => dayName(d + 1, "short"));
  const longDays = Array.from({ length: 7 }, (_, d) => dayName(d + 1, "long"));
  const heatLead = busiest
    ? `${
        ties > 0
          ? t("Busiest times: {day}, {hour}, and {k} more, with {n} actions each.", { day: longDays[busiest.dow - 1], hour: bandNames[busiest.band], k: ties, n: busiest.n })
          : t("Busiest time: {day}, {hour}, with {n} actions.", { day: longDays[busiest.dow - 1], hour: bandNames[busiest.band], n: busiest.n })
      } ${t("{m} actions were outside office hours.", { m: outside })}`
    : "";

  const chip = (text: string, href: string) => (
    <span className="inline-flex items-center rounded-full border border-line bg-white pl-3">
      {text}
      <Link prefetch={false} scroll={false} href={href} className="focus-inset inline-flex h-11 w-11 items-center justify-center no-underline">
        <span aria-hidden="true">✕</span>
        <span className="sr-only">{t("Remove")} {text}</span>
      </Link>
    </span>
  );
  const officeChoices = [...report.offices].sort((a, b) => a.name.localeCompare(b.name));

  return (
    <section aria-labelledby="report-title" className="space-y-4">
      <h2 id="report-title" className="text-lg font-bold">{t("Records report")}</h2>
      <ReportPending stamp={report.asOf}>
        <div className="no-print space-y-3">
          <div>
            <p className="label">{t("Period")}</p>
            <TabNav
              label={t("Period")}
              scroll={false}
              items={RANGES.map((r) => ({ key: String(r), href: reportHref(base, { range: r }), label: t(rangeNoun(r)), current: r === report.days }))}
            />
          </div>
          <Form action="/" prefetch={false} scroll={false} className="space-y-1">
            <input type="hidden" name="range" value={report.days} />
            <div className="flex flex-wrap items-end gap-3">
              <div className="w-full sm:w-72">
                <label htmlFor="rf-office" className="label">{t("Office")}</label>
                <select id="rf-office" name="office" defaultValue={f.office?.code ?? ""} aria-describedby="rf-office-hint" className="input min-h-12">
                  <option value="">{t("All offices")}</option>
                  {officeChoices.map((x) => <option key={x.code} value={x.code}>{x.name}</option>)}
                </select>
              </div>
              <div className="w-full sm:w-56">
                <label htmlFor="rf-tx" className="label">{t("Type of client")}</label>
                <select id="rf-tx" name="tx" defaultValue={f.tx ?? ""} className="input min-h-12">
                  <option value="">{t("All types")}</option>
                  {(["G2C", "G2G", "G2B", "none"] as TxFilter[]).map((x) => <option key={x} value={x}>{t(TX_REPORT_LABEL[x])}</option>)}
                </select>
              </div>
              <button className="btn-primary min-h-12 w-full sm:w-auto">
                <span className="group-data-[pending=true]:hidden">{t("Apply filters")}</span>
                <span className="hidden group-data-[pending=true]:inline">{t("Updating…")}</span>
              </button>
            </div>
            <p id="rf-office-hint" className="text-sm text-slate-600">{t("Office: records that are in that office now, or were finished there.")}</p>
          </Form>
          {params.office && !f.office && (
            <p role="status" className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-2 text-amber-900">{t("That office was not found, so all offices are shown.")}</p>
          )}
        </div>

        <p className="print-only text-sm">
          {t("Period")}: {periodText} · {f.office?.name ?? t("All offices")} · {f.tx ? t(TX_REPORT_LABEL[f.tx]) : t("All types")}
        </p>

        <div className="space-y-4 group-data-[pending=true]:opacity-60">
          <p className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
            <span>{periodText}</span>
            {f.office && chip(t("Office: {name}", { name: f.office.name }), reportHref(base, { office: null }))}
            {f.tx && chip(t("Type of client: {type}", { type: t(TX_REPORT_LABEL[f.tx]) }), reportHref(base, { tx: null }))}
            {filtered && <Link prefetch={false} scroll={false} href={clearHref} className={`${linkCls} no-print`}>{t("Clear all filters")}</Link>}
            {seeHref && <Link prefetch={false} href={seeHref} className={`${linkCls} no-print`}>{t("See these records")}</Link>}
          </p>
          <p className="text-sm text-slate-600">{t("The records list leaves out confidential records, so it can show fewer than this count.")}</p>
          <p className="no-print text-sm text-slate-600">{t("Tip: click a bar to show only that office or type. Click it again to show all.")}</p>
          {filtered && k.logged + k.finished + k.openNow === 0 && (
            <p role="status" className="rounded-lg border border-line bg-white px-4 py-3">
              {t("No records match these filters in this period. Try a longer period or clear the filters.")}{" "}
              <Link prefetch={false} scroll={false} href={clearHref} className={linkCls}>{t("Clear all filters")}</Link>
            </p>
          )}

          <StatStrip label={t("Records report")} items={kpis} />

          <ChartTips>
            <div className="grid items-start gap-6 lg:grid-cols-12">
              <ReportCard
                id="keepup" className="lg:col-span-8" title={t("Is the system keeping up?")} lead={t(pile.key, pile.vars)}
                empty={k.logged + k.finished === 0 ? t("Nothing was logged or finished in this period.") : undefined}
                {...cardProps}
                csv={csv("keeping-up", [t(grainHead), t("Logged"), t("Finished"), t("Difference")], series.map((p) => [p.start, p.logged, p.finished, p.logged - p.finished]))}
                table={
                  <DataTable head={[{ text: t(grainHead) }, { text: t("Logged"), num: true }, { text: t("Finished"), num: true }, { text: t("Difference"), num: true }]}>
                    {series.map((p) => (
                      <tr key={p.start}>
                        <th scope="row" className={rowTh}>{short(p.start)}</th>
                        <td className={tdR}>{p.logged}</td>
                        <td className={tdR}>{p.finished}</td>
                        <td className={tdR}>{p.logged - p.finished > 0 ? "+" : ""}{p.logged - p.finished}</td>
                      </tr>
                    ))}
                  </DataTable>
                }
              >
                <p className="flex flex-wrap gap-x-5 text-sm">
                  <span className="inline-flex items-center gap-2"><span aria-hidden="true" className="inline-block h-0.5 w-6 bg-chart-1" />{t("Logged")}</span>
                  <span className="inline-flex items-center gap-2"><span aria-hidden="true" className="inline-block h-0.5 w-6 bg-chart-3" />{t("Finished")}</span>
                </p>
                <LineChart
                  id="keepup" ticks={keepTicks} labels={xl}
                  series={[{ label: t("Logged"), values: series.map((p) => p.logged), color: 1 }, { label: t("Finished"), values: series.map((p) => p.finished), color: 3 }]}
                  tips={series.map((p) => t("{when}: {a} logged, {b} finished", { when: short(p.start), a: p.logged, b: p.finished }))}
                />
              </ReportCard>

              <ReportCard
                id="open" className="lg:col-span-4" title={t("Open records over time")}
                lead={t("Open records went from {a} to {b} in this period.", { a: k.openStart, b: endOpen })}
                empty={k.openStart === 0 && series.every((p) => p.openEnd === 0) ? t("No records were open in this period.") : undefined}
                {...cardProps}
                csv={csv("open", [t("Date"), t("Open at the end")], series.map((p) => [p.start, p.openEnd]))}
                table={
                  <DataTable head={[{ text: t("Date") }, { text: t("Open at the end"), num: true }]}>
                    {series.map((p) => (
                      <tr key={p.start}>
                        <th scope="row" className={rowTh}>{short(p.start)}</th>
                        <td className={tdR}>{p.openEnd}</td>
                      </tr>
                    ))}
                  </DataTable>
                }
              >
                <LineChart
                  id="open" ticks={openTicks} labels={xlOpen}
                  series={[{ label: t("Open"), values: series.map((p) => p.openEnd), color: 2, wash: true }]}
                  tips={series.map((p) => t("{when}: {n} open", { when: short(p.start), n: p.openEnd }))}
                />
              </ReportCard>

              <ReportCard
                id="where" className="lg:col-span-7" title={t("Where open records are now")} sub={t("Right now. The period does not change this chart.")}
                lead={lead3 ? t(lead3.key, lead3.vars) : undefined}
                empty={top[0] ? undefined : t("No open records right now. Nothing is waiting.")}
                {...cardProps}
                filtered={false}
                csv={csv("open-by-office", [t("Office"), t("Office code"), t("Open now"), t("Late"), t("Logged"), t("Finished")], report.offices.map((x) => [x.name, x.code, x.open, x.openLate, x.logged, x.finished]))}
                table={
                  <DataTable head={[{ text: t("Office") }, { text: t("Open now"), num: true }, { text: t("Late"), num: true }, { text: t("Logged"), num: true }, { text: t("Finished"), num: true }, { text: t("See records") }]}>
                    {officeTable.map((x) => {
                      const href = recordsHref({ office: x.code, open: true, tx: f.tx });
                      return (
                        <tr key={x.code}>
                          <th scope="row" className={rowTh}>{x.name}</th>
                          <td className={tdR}>{x.open}</td>
                          <td className={tdR}>{x.openLate}</td>
                          <td className={tdR}>{x.logged}</td>
                          <td className={tdR}>{x.finished}</td>
                          <td className="px-3 py-2">{href ? <Link prefetch={false} href={href} className={linkCls}>{t("See records")}</Link> : "—"}</td>
                        </tr>
                      );
                    })}
                  </DataTable>
                }
              >
                <p className="flex flex-wrap gap-x-5 text-sm">
                  <span className="inline-flex items-center gap-2"><span aria-hidden="true" className="inline-block h-3 w-6 bg-chart-2" />{t("Not late")}</span>
                  <span className="inline-flex items-center gap-2"><span aria-hidden="true" className="inline-block h-3 w-6 bg-red-700" />{t("Late")}</span>
                </p>
                <HBarList rows={officeRows} max={openMax} />
              </ReportCard>

              <div className="min-w-0 space-y-6 lg:col-span-5">
                <ReportCard
                  id="types" title={t("Records by type of client")}
                  lead={lead4 ? [lead4, lead4.extra].filter((x) => x !== undefined).map((x) => t(x.key, trType(x.vars))).join(" ") : undefined}
                  empty={txTotal === 0 ? t("No records were logged in this period.") : undefined}
                  {...cardProps}
                  csv={csv("by-type", [t("Type of client"), t("Logged"), t("Share"), t("Open now")], ranked.map((r) => [t(TX_REPORT_LABEL[r.tx]), r.logged, r.share === null ? "" : r.share + "%", r.open]))}
                  table={
                    <DataTable head={[{ text: t("Type of client") }, { text: t("Logged"), num: true }, { text: t("Share"), num: true }, { text: t("Open now"), num: true }, { text: t("See records") }]}>
                      {ranked.map((r) => {
                        const href = recordsHref({ tx: r.tx, from: report.period.from, to: report.period.to, office: f.office?.code });
                        return (
                          <tr key={r.tx}>
                            <th scope="row" className={rowTh}>{t(TX_REPORT_LABEL[r.tx])}</th>
                            <td className={tdR}>{r.logged}</td>
                            <td className={tdR}>{r.share === null ? "—" : r.share + "%"}</td>
                            <td className={tdR}>{r.open}</td>
                            <td className="px-3 py-2">{href ? <Link prefetch={false} href={href} className={linkCls}>{t("See records")}</Link> : "—"}</td>
                          </tr>
                        );
                      })}
                    </DataTable>
                  }
                >
                  <HBarList rows={txRows} max={Math.max(0, ...ranked.map((r) => r.logged))} />
                </ReportCard>

                <ReportCard
                  id="stages" title={t("How far records got")}
                  lead={t("{p} of records logged in this period are finished.", { p: finishedShare + "%" })}
                  empty={loggedN === 0 ? t("No records were logged in this period.") : undefined}
                  {...cardProps}
                  csv={csv("stages", [t("Stage"), t("Reached this stage or later"), t("Share"), t("Now at this stage")], report.funnel.map((s) => [t(STAGE_LABEL[s.stage]), s.reached, (pct(s.reached, loggedN) ?? 0) + "%", s.now]))}
                  table={
                    <DataTable head={[{ text: t("Stage") }, { text: t("Reached this stage or later"), num: true }, { text: t("Share"), num: true }, { text: t("Now at this stage"), num: true }]}>
                      {report.funnel.map((s, i) => {
                        const href = i < STAGES.length - 1 ? recordsHref({ status: s.stage, from: report.period.from, to: report.period.to, office: f.office?.code, tx: f.tx }) : null;
                        return (
                          <tr key={s.stage}>
                            <th scope="row" className={rowTh}>{t(STAGE_LABEL[s.stage])}</th>
                            <td className={tdR}>{s.reached}</td>
                            <td className={tdR}>{pct(s.reached, loggedN) ?? 0}%</td>
                            <td className={tdR}>{href ? <Link prefetch={false} href={href} className={linkCls}>{s.now}</Link> : s.now}</td>
                          </tr>
                        );
                      })}
                    </DataTable>
                  }
                >
                  <HBarList rows={stageRows} max={loggedN} />
                </ReportCard>
              </div>

              <ReportCard
                id="heat" className="lg:col-span-12" title={t("When work is done")}
                sub={`${t("Actions on records by day and hour, Manila time.")} ${t("Office hours: 7 AM to 7 PM, Monday to Friday.")}`}
                lead={heatLead}
                empty={busiest ? undefined : t("No actions were recorded in this period.")}
                {...cardProps}
                csv={csv("when-work-is-done", [t("Day"), ...bandNames], grid.map((row, d) => [longDays[d], ...row]))}
              >
                <div className="hidden md:block">
                  <HeatTable grid={grid} max={report.heat.max} rows="days" dayNames={shortDays} bandNames={bandNames} corner={t("Day")} label={t("When work is done")} />
                </div>
                <div className="md:hidden">
                  <div tabIndex={0} role="region" aria-label={t("When work is done")} className="overflow-x-auto">
                    <HeatTable grid={grid} max={report.heat.max} rows="bands" dayNames={shortDays} bandNames={bandNames} corner={t("Time of day")} label={t("When work is done")} />
                  </div>
                </div>
                <HeatLegend max={report.heat.max} t={t} />
              </ReportCard>
            </div>
          </ChartTips>
        </div>
      </ReportPending>
    </section>
  );
}
