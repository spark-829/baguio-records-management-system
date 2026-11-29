import { describe, expect, it } from "vitest";
import { activityDetail, activityText, groupByDay, parseActivity, type ActivityRow } from "../src/lib/account-activity";

const row = (o: Partial<ActivityRow> = {}): ActivityRow => ({ at: "2026-11-29T01:00:00Z", kind: "login_success", tracking_no: null, office: null, ip: null, user_agent: null, ...o });
const CHROME = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36";

describe("activityText", () => {
  it("covers every kind", () => {
    expect(activityText(row()).key).toBe("Signed in");
    expect(activityText(row({ kind: "login_failed" })).key).toBe("Wrong password");
    expect(activityText(row({ kind: "account_locked" })).key).toBe("Account locked after too many wrong passwords");
    expect(activityText(row({ kind: "logout" })).key).toBe("Signed out");
    expect(activityText(row({ kind: "idle_logout" })).key).toBe("Signed out after no activity");
    expect(activityText(row({ kind: "mfa_verified" })).key).toBe("Entered the two-step sign-in code");
    expect(activityText(row({ kind: "view_record", tracking_no: "IN-2026-0001" }))).toEqual({ key: "Opened {no}", vars: { no: "IN-2026-0001" } });
    expect(activityText(row({ kind: "view_record" })).key).toBe("Opened a record");
    expect(activityText(row({ kind: "download", tracking_no: "IN-2026-0001" })).key).toBe("Downloaded a file from {no}");
    expect(activityText(row({ kind: "download" })).key).toBe("Downloaded a file");
    expect(activityText(row({ kind: "registered", tracking_no: "IN-1" })).key).toBe("Registered {no}");
    expect(activityText(row({ kind: "forwarded", tracking_no: "IN-1", office: "CGSO" }))).toEqual({ key: "Forwarded {no} to {office}", vars: { no: "IN-1", office: "CGSO" } });
    expect(activityText(row({ kind: "forwarded", tracking_no: "IN-1" })).key).toBe("Forwarded {no}");
    expect(activityText(row({ kind: "received", tracking_no: "IN-1" })).key).toBe("Received {no}");
    expect(activityText(row({ kind: "route_other", tracking_no: "IN-1" })).key).toBe("Updated {no}");
    expect(activityText(row({ kind: "password_changed" })).key).toBe("Changed your password");
    expect(activityText(row({ kind: "signout_others" })).key).toBe("Signed out of all other devices");
    expect(activityText(row({ kind: "weird" })).key).toBe("Other activity");
  });
});

describe("activityDetail", () => {
  it("joins device and address", () => {
    expect(activityDetail(row({ user_agent: CHROME, ip: "203.0.113.4" }))).toBe("Chrome on Windows · 203.0.113.4");
    expect(activityDetail(row({ ip: "203.0.113.4" }))).toBe("203.0.113.4");
    expect(activityDetail(row({ user_agent: CHROME }))).toBe("Chrome on Windows");
    expect(activityDetail(row())).toBe("");
  });
});

describe("groupByDay", () => {
  it("groups by Manila day in input order", () => {
    const rows = [
      row({ at: "2026-11-29T05:00:00Z" }),
      row({ at: "2026-11-28T16:30:00Z" }), // 00:30 on the 29th in Manila
      row({ at: "2026-11-28T10:00:00Z" }),
      row({ at: "2026-11-20T10:00:00Z" }),
    ];
    const g = groupByDay(rows, "2026-11-29");
    expect(g.map((x) => [x.day, x.when, x.rows.length])).toEqual([
      ["2026-11-29", "today", 2],
      ["2026-11-28", "yesterday", 1],
      ["2026-11-20", null, 1],
    ]);
  });
});

describe("parseActivity", () => {
  it("drops bad rows", () => {
    expect(parseActivity(null)).toEqual([]);
    const out = parseActivity([{ at: "nope", kind: "x" }, null, { at: "2026-11-29T01:00:00Z", kind: "logout", ip: "1.1.1.1" }]);
    expect(out).toEqual([{ at: "2026-11-29T01:00:00Z", kind: "logout", tracking_no: null, office: null, ip: "1.1.1.1", user_agent: null }]);
  });
});
