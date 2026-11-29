// Pure logic for the administrator's Dashboard (Overview tab): 4-week figures.
import { kpiCompare, openPile } from "./flow-analytics";

export const WINDOW_DAYS = 28;

export interface DayRow {
  day: string;
  signedIn: number;
  loginFailed: number;
  confidentialOpened: number;
  downloads: number;
  afterHours: number;
  logged: number;
  finished: number;
  finishedOnTime: number;
  finishedWithDue: number;
}
export type Totals = Omit<DayRow, "day">;
export interface DashboardDaily {
  asOf: string;
  days: number;
  openNow: number;
  today: { logged: number; finished: number };
  signedInPeople: number;
  prevSignedInPeople: number;
  passwordHelpOpen: number;
  daily: DayRow[];
}
export type Better = "lower" | "higher" | "neutral";

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
const num = (x: unknown) => Number(x) || 0;
const str = (x: unknown) => (typeof x === "string" ? x : "");
const list = (x: unknown): Record<string, unknown>[] => (Array.isArray(x) ? x.filter(isObj) : []);

export function parseDaily(raw: unknown): DashboardDaily | null {
  if (!isObj(raw)) return null;
  const t = isObj(raw.today) ? raw.today : {};
  const daily = list(raw.daily)
    .map((r) => ({
      day: str(r.day),
      signedIn: num(r.signed_in),
      loginFailed: num(r.login_failed),
      confidentialOpened: num(r.confidential_opened),
      downloads: num(r.downloads),
      afterHours: num(r.after_hours),
      logged: num(r.logged),
      finished: num(r.finished),
      finishedOnTime: num(r.finished_on_time),
      finishedWithDue: num(r.finished_with_due),
    }))
    .filter((r) => /^\d{4}-\d{2}-\d{2}$/.test(r.day))
    .sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
  return {
    asOf: str(raw.as_of),
    days: num(raw.days) || WINDOW_DAYS,
    openNow: num(raw.open_now),
    today: { logged: num(t.logged), finished: num(t.finished) },
    signedInPeople: num(raw.signed_in_people),
    prevSignedInPeople: num(raw.prev_signed_in_people),
    passwordHelpOpen: num(raw.password_help_open),
    daily,
  };
}

export function sumDays(rows: DayRow[]): Totals {
  const t: Totals = { signedIn: 0, loginFailed: 0, confidentialOpened: 0, downloads: 0, afterHours: 0, logged: 0, finished: 0, finishedOnTime: 0, finishedWithDue: 0 };
  for (const r of rows) {
    t.signedIn += r.signedIn;
    t.loginFailed += r.loginFailed;
    t.confidentialOpened += r.confidentialOpened;
    t.downloads += r.downloads;
    t.afterHours += r.afterHours;
    t.logged += r.logged;
    t.finished += r.finished;
    t.finishedOnTime += r.finishedOnTime;
    t.finishedWithDue += r.finishedWithDue;
  }
  return t;
}

/** Current window = the newest half; previous = the rest (an odd length gives the extra, oldest row to the previous window). */
export function splitWindows(daily: DayRow[]): { cur: DayRow[]; prev: DayRow[]; curSum: Totals; prevSum: Totals } {
  const half = Math.floor(daily.length / 2);
  const cur = daily.slice(daily.length - half);
  const prev = daily.slice(0, daily.length - half);
  return { cur, prev, curSum: sumDays(cur), prevSum: sumDays(prev) };
}

export function hasData(rows: DayRow[]): boolean {
  return rows.some((r) => r.signedIn + r.loginFailed + r.downloads + r.logged + r.finished > 0);
}

/** End-of-day open count for each row, oldest first, walking back from `openNow` (an estimate; only openNow is exact). */
export function openSeries(days: DayRow[], today: { logged: number; finished: number }, openNow: number): number[] {
  if (!days.length) return [];
  const endOfYesterday = Math.max(0, openNow - today.logged + today.finished);
  return openPile(days.slice(1), endOfYesterday);
}

/** Whole 7-day chunks from the start of the window. */
export function weekBuckets(cur: DayRow[]): { start: string; logged: number; finished: number }[] {
  const out: { start: string; logged: number; finished: number }[] = [];
  for (let i = 0; i < Math.floor(cur.length / 7); i++) {
    const chunk = cur.slice(i * 7, i * 7 + 7);
    out.push({ start: chunk[0].day, logged: chunk.reduce((a, r) => a + r.logged, 0), finished: chunk.reduce((a, r) => a + r.finished, 0) });
  }
  return out;
}

export function trendText(
  value: number,
  prev: number | null,
  better: Better,
  against: "previous" | "ago" = "previous",
): { key: string; vars: Record<string, number>; tone: "worse" | "plain" } {
  if (prev === null) return { key: "No figures for the previous {period}", vars: {}, tone: "plain" };
  const vars = { value: prev };
  if (value === prev) {
    return { key: against === "ago" ? "Same as 4 weeks ago" : "Same as the previous {period}", vars, tone: "plain" };
  }
  if (better === "neutral") {
    return { key: value > prev ? "Up from {value} in the previous {period}" : "Down from {value} in the previous {period}", vars, tone: "plain" };
  }
  const good = kpiCompare(value, prev, better) === "better";
  const key =
    against === "ago"
      ? good ? "Better than 4 weeks ago ({value})" : "Worse than 4 weeks ago ({value})"
      : good ? "Better than the previous {period} ({value})" : "Worse than the previous {period} ({value})";
  return { key, vars, tone: good ? "plain" : "worse" };
}
