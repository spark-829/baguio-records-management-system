// Pure logic for the administrator's Dashboard (Overview tab): the "Records report".
import { kpiCompare, pct, topWithOther } from "./flow-analytics";
import { csvDocument } from "./csv";

export type Better = "lower" | "higher" | "neutral";
export type Range = 7 | 30 | 90 | 365;
export type TxFilter = "G2C" | "G2G" | "G2B" | "none";
export type Grain = "day" | "week" | "month";
export type Stage = "registered" | "forwarded" | "received" | "under_action" | "finished";
export const RANGES: Range[] = [7, 30, 90, 365];
export const STAGES: Stage[] = ["registered", "forwarded", "received", "under_action", "finished"];
export const MIN_DUE = 5; // fewer finished records with a due date than this: no on-time %
export const TX_REPORT_LABEL: Record<TxFilter, string> = { G2C: "Citizen", G2G: "Government office", G2B: "Business", none: "Not set" };
export const STAGE_LABEL: Record<Stage, string> = { registered: "Registered", forwarded: "Forwarded", received: "Received", under_action: "Being worked on", finished: "Finished" };
export const rangeNoun = (d: Range) => (d === 7 ? "7 days" : d === 30 ? "30 days" : d === 90 ? "90 days" : "12 months");

const TX_ORDER: TxFilter[] = ["G2C", "G2G", "G2B", "none"];

export interface ReportParams { range: Range; office: string | null; tx: TxFilter | null }
export interface ReportPoint { start: string; logged: number; finished: number; openEnd: number }
export interface ReportOffice { code: string; name: string; open: number; openLate: number; logged: number; finished: number }
export interface ReportTx { tx: TxFilter; logged: number; open: number }
export interface ReportStage { stage: Stage; reached: number; now: number }
export interface HeatCell { dow: number; band: number; n: number }
export interface ReportKpi {
  logged: number; prevLogged: number; finished: number; prevFinished: number; onTime: number; withDue: number;
  prevOnTime: number; prevWithDue: number; openNow: number; openLateNow: number; openStart: number; todayLogged: number; todayFinished: number;
}
export interface AdminReport {
  asOf: string; today: string; days: Range; grain: Grain;
  period: { from: string; to: string }; prev: { from: string; to: string };
  filter: { office: { code: string; name: string } | null; tx: TxFilter | null };
  kpi: ReportKpi; series: ReportPoint[]; offices: ReportOffice[]; byTx: ReportTx[]; funnel: ReportStage[];
  heat: { max: number; cells: HeatCell[] }; passwordHelpOpen: number;
}

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
const num = (x: unknown) => Number(x) || 0;
const str = (x: unknown) => (typeof x === "string" ? x : "");
const list = (x: unknown): Record<string, unknown>[] => (Array.isArray(x) ? x.filter(isObj) : []);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const date = (x: unknown) => (DATE_RE.test(str(x)) ? str(x) : "");
const txOf = (x: unknown): TxFilter | null => (x === "G2C" || x === "G2G" || x === "G2B" || x === "none" ? x : null);

export function reportParams(sp: Record<string, string | string[] | undefined>): ReportParams {
  const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const r = Number(first(sp.range));
  const range = (RANGES as number[]).includes(r) ? (r as Range) : 30;
  const o = (first(sp.office) ?? "").trim().toUpperCase();
  const office = /^[A-Z0-9-]{1,20}$/.test(o) ? o : null;
  return { range, office, tx: txOf(first(sp.tx)) };
}

export function reportHref(p: ReportParams, patch: Partial<ReportParams> = {}): string {
  const m = { ...p, ...patch };
  const q = new URLSearchParams();
  if (m.range !== 30) q.set("range", String(m.range));
  if (m.office) q.set("office", m.office);
  if (m.tx) q.set("tx", m.tx);
  const s = q.toString();
  return s ? "/?" + s : "/";
}

/** A /records link for the same slice. Null when /records cannot filter it (type "Not set"). */
export function recordsHref(o: { from?: string; to?: string; office?: string | null; tx?: TxFilter | null; open?: boolean; status?: string }): string | null {
  if (o.tx === "none") return null;
  const q = new URLSearchParams();
  if (o.status) q.set("status", o.status);
  if (o.office) { q.set("office", o.office); q.set("here", "1"); }
  if (o.from) q.set("from", o.from);
  if (o.to) q.set("to", o.to);
  if (o.open) q.set("open", "1");
  if (o.tx) q.set("tx", o.tx);
  const s = q.toString();
  return s ? "/records?" + s : "/records";
}

export function parseReport(raw: unknown): AdminReport | null {
  if (!isObj(raw)) return null;
  const d = num(raw.days);
  const days: Range = (RANGES as number[]).includes(d) ? (d as Range) : 30;
  const grain: Grain = raw.grain === "week" || raw.grain === "month" ? raw.grain : "day";
  const per = isObj(raw.period) ? raw.period : {};
  const prv = isObj(raw.prev) ? raw.prev : {};
  const flt = isObj(raw.filter) ? raw.filter : {};
  const fo = isObj(flt.office) ? flt.office : null;
  const k = isObj(raw.kpi) ? raw.kpi : {};
  const series = list(raw.series)
    .map((r) => ({ start: str(r.start), logged: num(r.logged), finished: num(r.finished), openEnd: num(r.open_end) }))
    .filter((r) => DATE_RE.test(r.start))
    .sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0));
  const offices = list(raw.offices)
    .filter((r) => typeof r.code === "string" && typeof r.name === "string")
    .map((r) => ({ code: str(r.code), name: str(r.name), open: num(r.open), openLate: num(r.open_late), logged: num(r.logged), finished: num(r.finished) }));
  const txRows = list(raw.by_tx);
  const byTx = TX_ORDER.map((tx) => {
    const row = txRows.find((r) => (r.tx === null || r.tx === undefined ? "none" : r.tx) === tx);
    return { tx, logged: num(row?.logged), open: num(row?.open) };
  });
  const funRows = list(raw.funnel);
  const funnel = STAGES.map((stage) => {
    const row = funRows.find((r) => r.stage === stage);
    return { stage, reached: num(row?.reached), now: num(row?.now) };
  });
  const heat = isObj(raw.heat) ? raw.heat : {};
  const cells = list(heat.cells)
    .map((c) => ({ dow: num(c.dow), band: num(c.band), n: num(c.n) }))
    .filter((c) => Number.isInteger(c.dow) && c.dow >= 1 && c.dow <= 7 && Number.isInteger(c.band) && c.band >= 0 && c.band <= 13 && c.n > 0);
  return {
    asOf: str(raw.as_of),
    today: date(raw.today),
    days,
    grain,
    period: { from: date(per.from), to: date(per.to) },
    prev: { from: date(prv.from), to: date(prv.to) },
    filter: { office: fo && typeof fo.code === "string" && typeof fo.name === "string" ? { code: fo.code, name: fo.name } : null, tx: txOf(flt.tx) },
    kpi: {
      logged: num(k.logged), prevLogged: num(k.prev_logged), finished: num(k.finished), prevFinished: num(k.prev_finished),
      onTime: num(k.on_time), withDue: num(k.with_due), prevOnTime: num(k.prev_on_time), prevWithDue: num(k.prev_with_due),
      openNow: num(k.open_now), openLateNow: num(k.open_late_now), openStart: num(k.open_start),
      todayLogged: num(k.today_logged), todayFinished: num(k.today_finished),
    },
    series,
    offices,
    byTx,
    funnel,
    heat: { max: num(heat.max), cells },
    passwordHelpOpen: num(raw.password_help_open),
  };
}

export function foldOffices(rows: ReportOffice[], n = 8): { top: ReportOffice[]; other: { count: number; open: number; openLate: number } | null } {
  const sorted = rows.filter((r) => r.open > 0).sort((a, b) => b.open - a.open || a.name.localeCompare(b.name));
  const { top, other } = topWithOther(sorted, n, "open");
  return { top, other: other ? { count: other.count, open: other.open, openLate: other.openLate } : null };
}

export function rankTx(rows: ReportTx[]): (ReportTx & { share: number | null })[] {
  const total = rows.reduce((a, r) => a + r.logged, 0);
  const real = rows.filter((r) => r.tx !== "none").sort((a, b) => b.logged - a.logged);
  const none = rows.filter((r) => r.tx === "none");
  return [...real, ...none].map((r) => ({ ...r, share: pct(r.logged, total) }));
}

type Sentence = { key: string; vars: Record<string, string | number> };

/** One or two true sentences about the client types. Callers translate vars.type and vars.type2 with t() first. */
export function txLead(rows: ReportTx[]): (Sentence & { extra?: Sentence }) | null {
  const total = rows.reduce((a, r) => a + r.logged, 0);
  if (total === 0) return null;
  const ranked = rankTx(rows);
  const none = ranked.find((r) => r.tx === "none")!;
  const set = ranked.filter((r) => r.tx !== "none" && r.logged > 0);
  const topSet = set[0];
  if (!topSet) return { key: "No records in this period have a type of client set.", vars: {} };
  if (none.logged >= topSet.logged) {
    return {
      key: "{n} of {total} records ({p}) have no type of client set.",
      vars: { n: none.logged, total, p: none.share + "%" },
      extra: { key: "The largest set type is {type}: {m} ({q}).", vars: { type: TX_REPORT_LABEL[topSet.tx], m: topSet.logged, q: topSet.share + "%" } },
    };
  }
  if (set[2] && set[2].logged === topSet.logged) {
    return { key: "All three set types are tied as the largest type of client: {n} each.", vars: { n: topSet.logged } };
  }
  if (set[1] && set[1].logged === topSet.logged) {
    return {
      key: "{type} and {type2} are tied as the largest type of client: {n} each.",
      vars: { type: TX_REPORT_LABEL[topSet.tx], type2: TX_REPORT_LABEL[set[1].tx], n: topSet.logged },
    };
  }
  return {
    key: "{type} is the largest type of client: {n} of {total} ({p}).",
    vars: { type: TX_REPORT_LABEL[topSet.tx], n: topSet.logged, total, p: topSet.share + "%" },
  };
}

/** Lead sentence for "Where open records are now". `top` is sorted by open, descending. */
/** Pass the full office list: ties are counted across every office with open records, not only the top 8 shown. */
export function officeLead(rows: ReportOffice[]): Sentence | null {
  const top = rows.filter((r) => r.open > 0).sort((a, b) => b.open - a.open || a.name.localeCompare(b.name));
  if (!top.length) return null;
  const k = top.filter((o) => o.open === top[0].open).length;
  if (k > 1) return { key: "{k} offices are tied for the most open records: {n} each.", vars: { k, n: top[0].open } };
  return { key: "{office} has the most open records: {n}, and {late} are late.", vars: { office: top[0].name, n: top[0].open, late: top[0].openLate } };
}

export function onTimeKpi(k: ReportKpi): { enough: boolean; pct: number | null; prevPct: number | null } {
  const enough = k.withDue >= MIN_DUE;
  return {
    enough,
    pct: enough ? pct(k.onTime, k.withDue) : null,
    prevPct: k.prevWithDue >= MIN_DUE ? pct(k.prevOnTime, k.prevWithDue) : null,
  };
}

/** 7 rows (Monday first) by 14 bands, zero-filled. */
export function heatGrid(cells: HeatCell[]): number[][] {
  const g = Array.from({ length: 7 }, () => Array<number>(14).fill(0));
  for (const c of cells) if (c.dow >= 1 && c.dow <= 7 && c.band >= 0 && c.band <= 13) g[c.dow - 1][c.band] += c.n;
  return g;
}

export function heatScale(max: number): { level: 1 | 2 | 3 | 4; from: number; to: number }[] {
  if (max <= 0) return [];
  const t = [1, 2, 3, 4].map((k) => Math.ceil((max * k) / 4));
  const out: { level: 1 | 2 | 3 | 4; from: number; to: number }[] = [];
  for (let i = 0; i < 4; i++) {
    const from = i === 0 ? 1 : t[i - 1] + 1;
    if (from <= t[i]) out.push({ level: (i + 1) as 1 | 2 | 3 | 4, from, to: t[i] });
  }
  return out;
}

export function heatLevel(n: number, max: number): 0 | 1 | 2 | 3 | 4 {
  if (n <= 0 || max <= 0) return 0;
  for (let k = 1; k <= 4; k++) if (n <= Math.ceil((max * k) / 4)) return k as 1 | 2 | 3 | 4;
  return 4;
}

export function heatSummary(grid: number[][]): { busiest: { dow: number; band: number; n: number } | null; ties: number; outside: number } {
  let busiest: { dow: number; band: number; n: number } | null = null;
  let outside = 0;
  grid.forEach((row, d) => {
    row.forEach((n, b) => {
      if (n > (busiest?.n ?? 0)) busiest = { dow: d + 1, band: b, n };
      if (d >= 5 || b === 0 || b === 13) outside += n;
    });
  });
  const top = (busiest as { n: number } | null)?.n ?? 0;
  const ties = top > 0 ? grid.flat().filter((n) => n === top).length - 1 : 0;
  return { busiest, ties, outside };
}

export function bandLabel(band: number): { key: string; vars: Record<string, number> } {
  if (band <= 0) return { key: "Before 7 AM", vars: {} };
  if (band >= 13) return { key: "7 PM or later", vars: {} };
  const h = band + 6;
  if (h < 12) return { key: "{h} AM", vars: { h } };
  if (h === 12) return { key: "12 PM", vars: {} };
  return { key: "{h} PM", vars: { h: h - 12 } };
}

export function csvHref(header: string[], rows: unknown[][]): string {
  return "data:text/csv;charset=utf-8," + encodeURIComponent(csvDocument(header, rows));
}

export function csvName(chart: string, days: Range, office: string | null, today: string): string {
  return `rms-${chart}-${days}d-${(office ?? "all").toLowerCase().replace(/[^a-z0-9-]/g, "")}-${today}.csv`;
}

export function trendText(
  value: number,
  prev: number | null,
  better: Better,
  against: "previous" | "start" = "previous",
  unit: "" | "%" = "",
): { key: string; vars: Record<string, number>; tone: "worse" | "plain" } {
  if (prev === null) return { key: "No figures for the previous {period}", vars: {}, tone: "plain" };
  const vars = { value: prev };
  if (value === prev) {
    return { key: against === "start" ? "Same as at the start of the period" : "Same as the previous {period}", vars, tone: "plain" };
  }
  if (better === "neutral") {
    return { key: value > prev ? "Up from {value} in the previous {period}" : "Down from {value} in the previous {period}", vars, tone: "plain" };
  }
  const good = kpiCompare(value, prev, better) === "better";
  const pc = unit === "%";
  const key =
    against === "start"
      ? good ? "Better than at the start of the period ({value})" : "Worse than at the start of the period ({value})"
      : pc
        ? good ? "Better than the previous {period} ({value}%)" : "Worse than the previous {period} ({value}%)"
        : good ? "Better than the previous {period} ({value})" : "Worse than the previous {period} ({value})";
  return { key, vars, tone: good ? "plain" : "worse" };
}
