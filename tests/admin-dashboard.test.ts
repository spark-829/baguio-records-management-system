import { describe, expect, it } from "vitest";
import { hasData, openSeries, parseDaily, splitWindows, sumDays, trendText, weekBuckets } from "../src/lib/admin-dashboard";
import type { DayRow } from "../src/lib/admin-dashboard";

const row = (o: Partial<DayRow> = {}): DayRow => ({
  day: "2026-11-01", signedIn: 0, loginFailed: 0, confidentialOpened: 0, downloads: 0, afterHours: 0, logged: 0, finished: 0, finishedOnTime: 0, finishedWithDue: 0, ...o,
});
const days = (n: number, f: (i: number) => Partial<DayRow> = () => ({})): DayRow[] =>
  Array.from({ length: n }, (_, i) => row({ day: new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10), ...f(i) }));

describe("parseDaily", () => {
  it("returns null for non-objects", () => {
    expect(parseDaily(null)).toBeNull();
    expect(parseDaily([1])).toBeNull();
    expect(parseDaily("x")).toBeNull();
  });
  it("fills defaults", () => {
    const d = parseDaily({})!;
    expect(d.days).toBe(28);
    expect(d.daily).toEqual([]);
    expect(d.today).toEqual({ logged: 0, finished: 0 });
  });
  it("reads snake_case, drops bad days and sorts ascending", () => {
    const d = parseDaily({
      as_of: "x", days: 14, open_now: 5, today: { logged: 1, finished: 2 }, signed_in_people: 3, prev_signed_in_people: 4, password_help_open: 2,
      daily: [
        { day: "2026-11-02", signed_in: 2, login_failed: 1, confidential_opened: 3, downloads: 4, after_hours: 5, logged: 6, finished: 7, finished_on_time: 8, finished_with_due: 9 },
        { day: "bad", signed_in: 9 },
        { day: "2026-11-01", signed_in: 1 },
      ],
    })!;
    expect(d).toMatchObject({ days: 14, openNow: 5, signedInPeople: 3, prevSignedInPeople: 4, passwordHelpOpen: 2, today: { logged: 1, finished: 2 } });
    expect(d.daily.map((r) => r.day)).toEqual(["2026-11-01", "2026-11-02"]);
    expect(d.daily[1]).toMatchObject({ signedIn: 2, loginFailed: 1, confidentialOpened: 3, downloads: 4, afterHours: 5, logged: 6, finished: 7, finishedOnTime: 8, finishedWithDue: 9 });
  });
});

describe("splitWindows", () => {
  it("splits 56 rows in half with sums", () => {
    const all = days(56, (i) => ({ logged: i < 28 ? 1 : 2 }));
    const w = splitWindows(all);
    expect(w.cur).toEqual(all.slice(28));
    expect(w.prev).toEqual(all.slice(0, 28));
    expect(w.curSum.logged).toBe(56);
    expect(w.prevSum.logged).toBe(28);
  });
  it("gives the extra row to the previous window on odd length", () => {
    const w = splitWindows(days(5));
    expect(w.cur).toHaveLength(2);
    expect(w.prev).toHaveLength(3);
  });
  it("handles empty", () => {
    const w = splitWindows([]);
    expect(w.cur).toEqual([]);
    expect(w.prevSum).toEqual(sumDays([]));
    expect(w.curSum.logged).toBe(0);
  });
});

describe("hasData", () => {
  it("is false for zeros and true with activity", () => {
    expect(hasData(days(3))).toBe(false);
    expect(hasData(days(3, (i) => (i === 2 ? { downloads: 1 } : {})))).toBe(true);
    expect(hasData(days(3, (i) => (i === 1 ? { signedIn: 1 } : {})))).toBe(true);
  });
});

describe("openSeries", () => {
  const cur = [row({ logged: 2, finished: 1 }), row({ logged: 0, finished: 3 }), row({ logged: 4, finished: 0 })];
  const today = { logged: 2, finished: 1 };
  it("walks back from the open count now", () => {
    const o = openSeries(cur, today, 10);
    expect(o).toEqual([8, 5, 9]);
    expect(o).toHaveLength(cur.length);
    expect(o[o.length - 1] + today.logged - today.finished).toBe(10);
  });
  it("clamps at 0", () => {
    expect(openSeries(cur, today, 0).every((v) => v >= 0)).toBe(true);
    expect(openSeries(cur, today, 0)[2]).toBe(0);
  });
  it("returns [] for no days", () => {
    expect(openSeries([], today, 10)).toEqual([]);
  });
});

describe("weekBuckets", () => {
  it("makes 4 buckets from 28 rows", () => {
    const cur = days(28, () => ({ logged: 1, finished: 2 }));
    const b = weekBuckets(cur);
    expect(b).toHaveLength(4);
    expect(b.map((x) => x.start)).toEqual([cur[0].day, cur[7].day, cur[14].day, cur[21].day]);
    expect(b[0]).toMatchObject({ logged: 7, finished: 14 });
  });
  it("makes 2 buckets from 14 rows", () => {
    expect(weekBuckets(days(14))).toHaveLength(2);
  });
});

describe("trendText", () => {
  it("lower is better", () => {
    expect(trendText(3, 5, "lower")).toMatchObject({ key: "Better than the previous {period} ({value})", tone: "plain", vars: { value: 5 } });
    expect(trendText(7, 5, "lower")).toMatchObject({ key: "Worse than the previous {period} ({value})", tone: "worse" });
    expect(trendText(5, 5, "lower")).toMatchObject({ key: "Same as the previous {period}", tone: "plain" });
  });
  it("higher is better", () => {
    expect(trendText(7, 5, "higher")).toMatchObject({ key: "Better than the previous {period} ({value})", tone: "plain" });
    expect(trendText(3, 5, "higher")).toMatchObject({ key: "Worse than the previous {period} ({value})", tone: "worse" });
  });
  it("neutral is always plain", () => {
    expect(trendText(7, 5, "neutral")).toMatchObject({ key: "Up from {value} in the previous {period}", tone: "plain" });
    expect(trendText(3, 5, "neutral")).toMatchObject({ key: "Down from {value} in the previous {period}", tone: "plain" });
    expect(trendText(5, 5, "neutral")).toMatchObject({ key: "Same as the previous {period}", tone: "plain" });
  });
  it("says so when there is no previous figure", () => {
    expect(trendText(3, null, "lower")).toEqual({ key: "No figures for the previous {period}", vars: {}, tone: "plain" });
  });
  it("uses the 4 weeks ago wording", () => {
    expect(trendText(3, 5, "lower", "ago").key).toBe("Better than 4 weeks ago ({value})");
    expect(trendText(7, 5, "lower", "ago")).toMatchObject({ key: "Worse than 4 weeks ago ({value})", tone: "worse" });
    expect(trendText(5, 5, "lower", "ago").key).toBe("Same as 4 weeks ago");
  });
});
