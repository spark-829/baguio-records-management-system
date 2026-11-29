import { describe, expect, it } from "vitest";
import { csvDocument } from "../src/lib/csv";
import {
  bandLabel, csvHref, csvName, foldOffices, heatGrid, heatLevel, heatScale, heatSummary, onTimeKpi, parseReport, rankTx,
  officeLead, recordsHref, reportHref, reportParams, trendText, txLead,
} from "../src/lib/admin-dashboard";
import type { ReportKpi, ReportOffice, ReportTx } from "../src/lib/admin-dashboard";

describe("reportParams", () => {
  it("has defaults", () => expect(reportParams({})).toEqual({ range: 30, office: null, tx: null }));
  it("reads the range", () => {
    expect(reportParams({ range: "7" }).range).toBe(7);
    expect(reportParams({ range: "15" }).range).toBe(30);
    expect(reportParams({ range: ["90", "7"] }).range).toBe(90);
  });
  it("cleans the office", () => {
    expect(reportParams({ office: " cgso " }).office).toBe("CGSO");
    expect(reportParams({ office: "<x>" }).office).toBeNull();
    expect(reportParams({ office: "A".repeat(21) }).office).toBeNull();
    expect(reportParams({ office: "CMO-PLD" }).office).toBe("CMO-PLD");
  });
  it("whitelists the type", () => {
    expect(reportParams({ tx: "none" }).tx).toBe("none");
    expect(reportParams({ tx: "g2c" }).tx).toBeNull();
    expect(reportParams({ tx: "X" }).tx).toBeNull();
  });
});

describe("reportHref", () => {
  const p = { range: 30 as const, office: null, tx: null };
  it("is / for the defaults", () => expect(reportHref(p)).toBe("/"));
  it("omits range 30 and can clear the office", () => {
    expect(reportHref({ ...p, office: "CGSO" }, { office: null })).toBe("/");
    expect(reportHref(p, { range: 7 })).toBe("/?range=7");
  });
  it("keeps the order range, office, tx", () => expect(reportHref({ range: 90, office: "CGSO", tx: "G2C" })).toBe("/?range=90&office=CGSO&tx=G2C"));
});

describe("recordsHref", () => {
  it("adds here=1 with an office", () => expect(recordsHref({ office: "CGSO" })).toBe("/records?office=CGSO&here=1"));
  it("is null for the Not set type", () => expect(recordsHref({ tx: "none" })).toBeNull());
  it("adds open=1", () => expect(recordsHref({ open: true })).toBe("/records?open=1"));
  it("puts status first", () =>
    expect(recordsHref({ tx: "G2B", from: "2026-11-01", to: "2026-11-29", office: "X", status: "received" })).toBe(
      "/records?status=received&office=X&here=1&from=2026-11-01&to=2026-11-29&tx=G2B",
    ));
  it("is /records with no args", () => expect(recordsHref({})).toBe("/records"));
});

describe("parseReport", () => {
  it("rejects non-objects", () => {
    expect(parseReport(null)).toBeNull();
    expect(parseReport([])).toBeNull();
    expect(parseReport("x")).toBeNull();
  });
  it("gives safe defaults for {}", () => {
    const r = parseReport({ days: 99, grain: "year" })!;
    expect(r.days).toBe(30);
    expect(r.grain).toBe("day");
    expect(r.byTx.map((x) => [x.tx, x.logged, x.open])).toEqual([["G2C", 0, 0], ["G2G", 0, 0], ["G2B", 0, 0], ["none", 0, 0]]);
    expect(r.funnel.map((x) => x.stage)).toEqual(["registered", "forwarded", "received", "under_action", "finished"]);
    expect(r.funnel.every((x) => x.reached === 0 && x.now === 0)).toBe(true);
    expect(r.kpi.logged).toBe(0);
    expect(r.filter).toEqual({ office: null, tx: null });
  });
  it("maps the kpi", () => {
    const r = parseReport({ kpi: { logged: 5, prev_logged: 4, open_late_now: 2, with_due: 9, today_finished: 1 } })!;
    expect(r.kpi).toMatchObject({ logged: 5, prevLogged: 4, openLateNow: 2, withDue: 9, todayFinished: 1 });
  });
  it("maps null tx to none and fixes the order", () => {
    const r = parseReport({ by_tx: [{ tx: null, logged: 230, open: 145 }, { tx: "G2B", logged: 3, open: 1 }, { tx: "G2C", logged: 27, open: 16 }] })!;
    expect(r.byTx).toEqual([
      { tx: "G2C", logged: 27, open: 16 },
      { tx: "G2G", logged: 0, open: 0 },
      { tx: "G2B", logged: 3, open: 1 },
      { tx: "none", logged: 230, open: 145 },
    ]);
  });
  it("drops bad heat cells", () => {
    const r = parseReport({ heat: { max: 4, cells: [{ dow: 8, band: 1, n: 1 }, { dow: 1, band: 14, n: 1 }, { dow: 1, band: 1, n: 0 }, { dow: 2, band: 3, n: 4 }] } })!;
    expect(r.heat).toEqual({ max: 4, cells: [{ dow: 2, band: 3, n: 4 }] });
  });
  it("drops series rows with a bad start and sorts", () => {
    const r = parseReport({ series: [{ start: "2026-11-02", logged: 1 }, { start: "bad" }, { start: "2026-11-01", logged: 2, open_end: 7 }] })!;
    expect(r.series.map((p) => p.start)).toEqual(["2026-11-01", "2026-11-02"]);
    expect(r.series[0].openEnd).toBe(7);
  });
  it("ignores a malformed filter office", () => {
    expect(parseReport({ filter: { office: { code: 5 }, tx: "G2C" } })!.filter).toEqual({ office: null, tx: "G2C" });
    expect(parseReport({ filter: { office: { code: "A", name: "Alpha" } } })!.filter.office).toEqual({ code: "A", name: "Alpha" });
  });
});

const office = (name: string, open: number, openLate = 0): ReportOffice => ({ code: name, name, open, openLate, logged: 0, finished: 0 });

describe("foldOffices", () => {
  it("folds beyond 8 into Other", () => {
    const rows = Array.from({ length: 10 }, (_, i) => office("O" + i, 20 - i, 1));
    const { top, other } = foldOffices(rows);
    expect(top).toHaveLength(8);
    expect(other).toEqual({ count: 2, open: 23, openLate: 2 });
  });
  it("excludes zero-open offices and sorts ties by name", () => {
    const { top, other } = foldOffices([office("B", 2), office("Z", 0), office("A", 2)]);
    expect(top.map((o) => o.name)).toEqual(["A", "B"]);
    expect(other).toBeNull();
  });
  it("has no Other for 8 or fewer", () => expect(foldOffices(Array.from({ length: 8 }, (_, i) => office("O" + i, 1))).other).toBeNull());
});

const tx = (a: number, b: number, c: number, n: number): ReportTx[] => [
  { tx: "G2C", logged: a, open: 0 }, { tx: "G2G", logged: b, open: 0 }, { tx: "G2B", logged: c, open: 0 }, { tx: "none", logged: n, open: 0 },
];

describe("officeLead", () => {
  it("counts ties across every office, not only the top 8", () =>
    expect(officeLead(Array.from({ length: 10 }, (_, i) => office(`O${i}`, 1)))).toEqual({ key: "{k} offices are tied for the most open records: {n} each.", vars: { k: 10, n: 1 } }));
  it("ignores offices with nothing open", () => expect(officeLead([office("A", 0)])).toBeNull());
  it("is null for no offices", () => expect(officeLead([])).toBeNull());
  it("names the single leader", () =>
    expect(officeLead([office("A", 5, 2), office("B", 3)])).toEqual({ key: "{office} has the most open records: {n}, and {late} are late.", vars: { office: "A", n: 5, late: 2 } }));
  it("counts ties", () =>
    expect(officeLead([office("A", 5), office("B", 5), office("C", 5), office("D", 1)])).toEqual({ key: "{k} offices are tied for the most open records: {n} each.", vars: { k: 3, n: 5 } }));
});

describe("rankTx and txLead", () => {
  it("sorts with none last and gives shares", () => {
    const r = rankTx(tx(10, 30, 20, 40));
    expect(r.map((x) => x.tx)).toEqual(["G2G", "G2B", "G2C", "none"]);
    expect(r.map((x) => x.share)).toEqual([30, 20, 10, 40]);
  });
  it("says Not set dominates, then names the largest set type", () => {
    expect(txLead(tx(27, 10, 7, 230))).toEqual({
      key: "{n} of {total} records ({p}) have no type of client set.",
      vars: { n: 230, total: 274, p: "84%" },
      extra: { key: "The largest set type is {type}: {m} ({q}).", vars: { type: "Citizen", m: 27, q: "10%" } },
    });
  });
  it("names a set type that is largest but under half", () => {
    expect(txLead(tx(10, 30, 20, 25))).toEqual({
      key: "{type} is the largest type of client: {n} of {total} ({p}).",
      vars: { type: "Government office", n: 30, total: 85, p: "35%" },
    });
  });
  it("reports a tie for largest", () => {
    expect(txLead(tx(30, 30, 5, 10))).toEqual({
      key: "{type} and {type2} are tied as the largest type of client: {n} each.",
      vars: { type: "Citizen", type2: "Government office", n: 30 },
    });
  });
  it("is null when nothing was logged", () => expect(txLead(tx(0, 0, 0, 0))).toBeNull());
  it("names a three-way tie", () =>
    expect(txLead(tx(5, 5, 5, 1))).toEqual({ key: "All three set types are tied as the largest type of client: {n} each.", vars: { n: 5 } }));
  it("says no type is set when only none has records", () =>
    expect(txLead(tx(0, 0, 0, 5))).toEqual({ key: "No records in this period have a type of client set.", vars: {} }));
});

const kpi = (o: Partial<ReportKpi>): ReportKpi => ({
  logged: 0, prevLogged: 0, finished: 0, prevFinished: 0, onTime: 0, withDue: 0, prevOnTime: 0, prevWithDue: 0,
  openNow: 0, openLateNow: 0, openStart: 0, todayLogged: 0, todayFinished: 0, ...o,
});

describe("onTimeKpi", () => {
  it("needs 5 finished records with a due date", () => {
    expect(onTimeKpi(kpi({ onTime: 4, withDue: 4 }))).toEqual({ enough: false, pct: null, prevPct: null });
    expect(onTimeKpi(kpi({ onTime: 3, withDue: 5 })).pct).toBe(60);
  });
  it("hides the previous % when it has too few", () => {
    expect(onTimeKpi(kpi({ onTime: 5, withDue: 5, prevOnTime: 2, prevWithDue: 4 })).prevPct).toBeNull();
    expect(onTimeKpi(kpi({ onTime: 5, withDue: 5, prevOnTime: 2, prevWithDue: 5 })).prevPct).toBe(40);
  });
});

describe("heat helpers", () => {
  it("builds a zero-filled 7x14 grid", () => {
    const g = heatGrid([{ dow: 1, band: 0, n: 3 }]);
    expect(g).toHaveLength(7);
    expect(g.every((r) => r.length === 14)).toBe(true);
    expect(g[0][0]).toBe(3);
    expect(g.flat().reduce((a, b) => a + b, 0)).toBe(3);
  });
  it("scales", () => {
    expect(heatScale(0)).toEqual([]);
    expect(heatScale(3).every((s) => s.from <= s.to)).toBe(true);
    expect(heatScale(100).map((s) => [s.from, s.to])).toEqual([[1, 25], [26, 50], [51, 75], [76, 100]]);
  });
  it("levels", () => {
    expect(heatLevel(0, 100)).toBe(0);
    expect(heatLevel(5, 0)).toBe(0);
    expect(heatLevel(1, 100)).toBe(1);
    expect(heatLevel(25, 100)).toBe(1);
    expect(heatLevel(26, 100)).toBe(2);
    expect(heatLevel(76, 100)).toBe(4);
    expect(heatLevel(100, 100)).toBe(4);
  });
  it("summarises", () => {
    const g = heatGrid([{ dow: 6, band: 5, n: 2 }, { dow: 1, band: 0, n: 1 }, { dow: 2, band: 13, n: 4 }, { dow: 3, band: 4, n: 9 }, { dow: 4, band: 4, n: 9 }]);
    expect(heatSummary(g)).toEqual({ busiest: { dow: 3, band: 4, n: 9 }, ties: 1, outside: 7 });
    expect(heatSummary(heatGrid([])).busiest).toBeNull();
  });
  it("labels bands", () => {
    expect(bandLabel(0).key).toBe("Before 7 AM");
    expect(bandLabel(13).key).toBe("7 PM or later");
    expect(bandLabel(1)).toEqual({ key: "{h} AM", vars: { h: 7 } });
    expect(bandLabel(6)).toEqual({ key: "12 PM", vars: {} });
    expect(bandLabel(7)).toEqual({ key: "{h} PM", vars: { h: 1 } });
  });
});

describe("csv helpers", () => {
  it("makes a data link that round-trips", () => {
    const href = csvHref(["A", "B"], [["x", 1]]);
    expect(href.startsWith("data:text/csv;charset=utf-8,%EF%BB%BF")).toBe(true);
    expect(decodeURIComponent(href.slice("data:text/csv;charset=utf-8,".length))).toBe(csvDocument(["A", "B"], [["x", 1]]));
  });
  it("guards formulas", () => {
    expect(decodeURIComponent(csvHref(["A"], [["=SUM(A1)"]]))).toContain("\"'=SUM(A1)\"");
  });
  it("names the file", () => {
    expect(csvName("open-by-office", 30, "CGSO", "2026-11-29")).toBe("rms-open-by-office-30d-cgso-2026-11-29.csv");
    expect(csvName("open", 7, null, "2026-11-29")).toBe("rms-open-7d-all-2026-11-29.csv");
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
  it("uses the start-of-period wording", () => {
    expect(trendText(3, 5, "lower", "start").key).toBe("Better than at the start of the period ({value})");
    expect(trendText(7, 5, "lower", "start")).toMatchObject({ key: "Worse than at the start of the period ({value})", tone: "worse" });
    expect(trendText(5, 5, "lower", "start").key).toBe("Same as at the start of the period");
  });
  it("adds the percent sign for a % unit", () => {
    expect(trendText(80, 70, "higher", "previous", "%").key).toBe("Better than the previous {period} ({value}%)");
    expect(trendText(60, 70, "higher", "previous", "%")).toMatchObject({ key: "Worse than the previous {period} ({value}%)", tone: "worse" });
    expect(trendText(70, 70, "higher", "previous", "%").key).toBe("Same as the previous {period}");
  });
});
