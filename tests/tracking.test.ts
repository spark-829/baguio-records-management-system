import { describe, expect, it } from "vitest";
import { arrivedAt, buildStops, nextSteps, spanText, stages, type TrackRoute } from "../src/lib/tracking";

const CGSO = { id: "o1", code: "CGSO", name: "City General Services Office" };
const CEO = { id: "o2", code: "CEO", name: "City Engineering Office" };
const CMO = { id: "o3", code: "CMO", name: "City Mayor's Office" };

const r = (id: string, status: TrackRoute["status"], at: string, from: typeof CGSO | null, to: typeof CGSO | null): TrackRoute => ({
  id,
  status,
  created_at: `2026-11-${at}:00Z`,
  from_office: from,
  to_office: to,
});

const routes: TrackRoute[] = [
  r("1", "registered", "20T01:00", CGSO, CGSO),
  r("2", "forwarded", "20T02:00", CGSO, CEO),
  r("3", "received", "20T05:00", CEO, CEO),
  r("4", "received", "20T06:00", CEO, CEO), // double receive
  r("5", "under_action", "21T01:00", CEO, CEO),
  r("6", "forwarded", "22T01:00", CEO, CMO),
];
const rec = { created_at: "2026-11-20T01:00:00Z", origin_office: CGSO, current_office: CMO };

describe("buildStops", () => {
  it("makes one stop per office visit, oldest first, with send and receive times", () => {
    const s = buildStops(routes, rec);
    expect(s.map((x) => x.office.code)).toEqual(["CGSO", "CEO", "CMO"]);
    expect(s[0]).toMatchObject({ loggedAt: rec.created_at, leftAt: "2026-11-20T02:00:00Z", sentTo: CEO });
    expect(s[1]).toMatchObject({ sentAt: "2026-11-20T02:00:00Z", sentFrom: CGSO, receivedAt: "2026-11-20T05:00:00Z", leftAt: "2026-11-22T01:00:00Z" });
    expect(s[2]).toMatchObject({ sentAt: "2026-11-22T01:00:00Z", receivedAt: null, leftAt: null });
    expect(arrivedAt(s[0])).toBe(rec.created_at);
    expect(arrivedAt(s[2])).toBe("2026-11-22T01:00:00Z");
  });

  it("gives an office visited twice two stops", () => {
    const back = [...routes, r("7", "received", "22T03:00", CMO, CMO), r("8", "forwarded", "22T04:00", CMO, CEO)];
    expect(buildStops(back, rec).map((x) => x.office.code)).toEqual(["CGSO", "CEO", "CMO", "CEO"]);
  });

  it("records when it was finished", () => {
    const done = [r("1", "registered", "20T01:00", CGSO, CGSO), r("2", "completed", "20T03:00", CGSO, CGSO), r("3", "archived", "20T04:00", CGSO, CGSO)];
    const s = buildStops(done, { ...rec, current_office: CGSO });
    expect(s).toHaveLength(1);
    expect(s[0].finishes).toEqual([
      { status: "completed", at: "2026-11-20T03:00:00Z" },
      { status: "archived", at: "2026-11-20T04:00:00Z" },
    ]);
  });

  it("falls back to the current office when there is no history", () => {
    expect(buildStops([], rec).map((x) => x.office.code)).toEqual(["CMO"]);
  });

  it("starts at the sending office when the first row is a send", () => {
    const s = buildStops([r("2", "forwarded", "20T02:00", CGSO, CEO)], rec);
    expect(s.map((x) => x.office.code)).toEqual(["CGSO", "CEO"]);
  });
});

describe("stages", () => {
  it("marks earlier stages done, the current one current, later ones to do", () => {
    const s = stages(routes, "forwarded", rec.created_at);
    expect(s.map((x) => x.state)).toEqual(["done", "current", "todo", "todo", "todo"]);
    expect(s[0].at).toBe("2026-11-20T01:00:00Z");
    expect(s[1].at).toBe("2026-11-22T01:00:00Z"); // latest send
    expect(s[2].at).toBeNull(); // the earlier receive belongs to the last office
  });

  it("shows every stage done for a finished record; skipped stages have no time", () => {
    const done = [r("1", "registered", "20T01:00", CGSO, CGSO), r("2", "completed", "20T03:00", CGSO, CGSO)];
    const s = stages(done, "completed", rec.created_at);
    expect(s.every((x) => x.state === "done")).toBe(true);
    expect(s[1].at).toBeNull();
    expect(s[4].at).toBe("2026-11-20T03:00:00Z");
  });

  it("times a stage from when it was entered, not from later notes that repeat the status", () => {
    const done = [
      r("1", "registered", "20T01:00", CGSO, CGSO),
      r("2", "completed", "20T03:00", CGSO, CGSO),
      r("3", "archived", "20T04:00", CGSO, CGSO),
      r("4", "archived", "25T04:00", CGSO, CGSO), // note on an archived record
    ];
    expect(stages(done, "archived", rec.created_at)[4].at).toBe("2026-11-20T03:00:00Z");
  });

  it("a send to the next office restarts the On the way time", () => {
    const two = [r("1", "registered", "20T01:00", CGSO, CGSO), r("2", "forwarded", "20T02:00", CGSO, CEO), r("3", "forwarded", "20T03:00", CEO, CMO)];
    expect(stages(two, "forwarded", rec.created_at)[1].at).toBe("2026-11-20T03:00:00Z");
  });

  it("uses the created time for a new record with no rows", () => {
    expect(stages([], "registered", rec.created_at)[0]).toMatchObject({ state: "current", at: rec.created_at });
  });
});

describe("nextSteps", () => {
  it("waits for the receiving office after a send", () => {
    const n = nextSteps({ status: "forwarded", direction: "incoming", currentOffice: "City Mayor's Office", charter: null });
    expect(n.map((x) => x.kind)).toEqual(["receive", "work", "finish", "file", "decide_route"]);
  });

  it("lists open charter steps, capped, with a count of the rest", () => {
    const charter = [1, 2, 3, 4, 5].map((n) => ({ n, action: `A${n}`, by: "Clerk", minutes: 5, done_at: n === 1 ? "2026-11-20T01:00:00Z" : null }));
    const n = nextSteps({ status: "received", direction: "incoming", currentOffice: "x", charter, max: 2 });
    expect(n.slice(0, 3)).toEqual([
      { kind: "charter", n: 2, action: "A2", by: "Clerk" },
      { kind: "charter", n: 3, action: "A3", by: "Clerk" },
      { kind: "more", n: 2 },
    ]);
  });

  it("an outgoing letter that is done still has to be sent out and filed", () => {
    expect(nextSteps({ status: "completed", direction: "outgoing", currentOffice: "x", charter: null }).map((x) => x.kind)).toEqual(["send_out", "file"]);
  });

  it("nothing after archiving", () => {
    expect(nextSteps({ status: "archived", direction: "incoming", currentOffice: "x", charter: null })).toEqual([]);
  });
});

describe("spanText", () => {
  it("picks minutes, hours or days", () => {
    expect(spanText("2026-11-20T01:00:00Z", "2026-11-20T01:25:00Z")).toEqual({ key: "{m} min", vars: { m: 25 } });
    expect(spanText("2026-11-20T01:00:00Z", "2026-11-20T04:10:00Z")).toEqual({ key: "{h} h {m} min", vars: { h: 3, m: 10 } });
    expect(spanText("2026-11-20T01:00:00Z", "2026-11-22T06:00:00Z")).toEqual({ key: "{d} d {h} h", vars: { d: 2, h: 5 } });
    expect(spanText("2026-11-20T02:00:00Z", "2026-11-20T01:00:00Z")).toEqual({ key: "{m} min", vars: { m: 0 } });
  });
});
