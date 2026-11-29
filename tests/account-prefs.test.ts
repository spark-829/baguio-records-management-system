import { describe, expect, it } from "vitest";
import {
  DEFAULT_PREFS, landingOptions, landingPath, parseAlertsForm, parseDateTimeForm, parsePrefs, parseStartForm, passwordErrors, serializePrefs, showsBell,
  type Who,
} from "../src/lib/account-prefs";

const uid = "u-1";
const staff: Who = { role: "staff", office_id: "o1" };
const officer: Who = { role: "records_officer", office_id: "o1" };
const admin: Who = { role: "admin" };
const auditor: Who = { role: "viewer", is_auditor: true, office_id: null };
const form = (o: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(o)) fd.set(k, v);
  return fd;
};

describe("parsePrefs", () => {
  it("gives defaults for missing, broken, foreign or too long input", () => {
    expect(parsePrefs(undefined, uid)).toEqual(DEFAULT_PREFS);
    expect(parsePrefs("not json", uid)).toEqual(DEFAULT_PREFS);
    expect(parsePrefs("[1]", uid)).toEqual(DEFAULT_PREFS);
    expect(parsePrefs(JSON.stringify({ uid: "other", rows: 100 }), uid)).toEqual(DEFAULT_PREFS);
    expect(parsePrefs(JSON.stringify({ uid, rows: 100, pad: "x".repeat(1100) }), uid)).toEqual(DEFAULT_PREFS);
    expect(parsePrefs(JSON.stringify({ uid: "", rows: 100 }), "")).toEqual(DEFAULT_PREFS);
  });
  it("keeps valid fields and resets each bad field alone", () => {
    const p = parsePrefs(JSON.stringify({ uid, landing: "records", rows: 100, sort: "nope", dueDays: 3, assistant: false, dateFmt: "iso", timeFmt: "99" }), uid);
    expect(p).toMatchObject({ landing: "records", rows: 100, sort: "newest", dueDays: 3, assistant: false, dateFmt: "iso", timeFmt: "12" });
  });
  it("reads alertKinds as a list", () => {
    expect(parsePrefs(JSON.stringify({ uid, alertKinds: ["due"] }), uid).alertKinds).toEqual({ receive: false, due: true });
    expect(parsePrefs(JSON.stringify({ uid, alertKinds: [] }), uid).alertKinds).toEqual({ receive: false, due: false });
    expect(parsePrefs(JSON.stringify({ uid, alertKinds: "due" }), uid).alertKinds).toEqual({ receive: true, due: true });
    expect(parsePrefs(JSON.stringify({ uid, alertKinds: [1] }), uid).alertKinds).toEqual({ receive: true, due: true });
  });
  it("round-trips through serializePrefs", () => {
    const p = { ...DEFAULT_PREFS, landing: "calendar" as const, rows: 200 as const, alertKinds: { receive: false, due: true }, dueDays: 2 as const, assistant: false };
    expect(parsePrefs(serializePrefs(uid, p), uid)).toEqual(p);
  });
});

describe("landing", () => {
  it("lists only routes the role has", () => {
    expect(landingOptions(admin).map((o) => o.key)).toEqual(["start", "records"]);
    expect(landingOptions(auditor).map((o) => o.key)).toEqual(["audit", "access"]);
    expect(landingOptions(staff).map((o) => o.key)).toEqual(["start", "records", "calendar"]);
    expect(landingOptions(officer).map((o) => o.href)).toEqual(["/", "/records", "/?cal=month"]);
  });
  it("falls back to the first option", () => {
    expect(landingPath("calendar", staff)).toBe("/?cal=month");
    expect(landingPath("calendar", admin)).toBe("/");
    expect(landingPath("records", auditor)).toBe("/admin/audit");
    expect(landingPath("access", auditor)).toBe("/admin/access");
  });
});

describe("form parsers", () => {
  it("parseStartForm checks landing, rows and sort", () => {
    expect(parseStartForm(form({ landing: "calendar" }), admin)).toBeNull();
    expect(parseStartForm(form({ landing: "records", rows: "75", sort: "due" }), staff)).toBeNull();
    expect(parseStartForm(form({ landing: "records", rows: "100", sort: "x" }), staff)).toBeNull();
    expect(parseStartForm(form({ landing: "records", rows: "100", sort: "due" }), staff)).toEqual({ landing: "records", rows: 100, sort: "due" });
    expect(parseStartForm(form({ landing: "audit" }), auditor)).toEqual({ landing: "audit" });
  });
  it("parseAlertsForm handles unchecked boxes and bad days", () => {
    expect(parseAlertsForm(form({ days: "4" }))).toBeNull();
    expect(parseAlertsForm(form({ days: "3" }))).toEqual({ alertKinds: { receive: false, due: false }, dueDays: 3 });
    expect(parseAlertsForm(form({ days: "7", receive: "on", due: "on" }))).toEqual({ alertKinds: { receive: true, due: true }, dueDays: 7 });
  });
  it("parseDateTimeForm", () => {
    expect(parseDateTimeForm(form({ date: "dmy", time: "24" }))).toEqual({ dateFmt: "dmy", timeFmt: "24" });
    expect(parseDateTimeForm(form({ date: "x", time: "24" }))).toBeNull();
  });
});

describe("passwordErrors", () => {
  it("checks each rule", () => {
    expect(passwordErrors("", "longenough")).toEqual({ current: "Enter your current password" });
    expect(passwordErrors("old", "1234567")).toEqual({ next: "Your new password must be at least 8 characters" });
    expect(passwordErrors("samesame1", "samesame1")).toEqual({ next: "Your new password must be different from the current one" });
    expect(passwordErrors("old", "a new sentence")).toBeNull();
  });
});

describe("showsBell", () => {
  it("needs an office and no admin role", () => {
    expect(showsBell(staff)).toBe(true);
    expect(showsBell(admin)).toBe(false);
    expect(showsBell(auditor)).toBe(false);
    expect(showsBell({ role: "admin", office_id: "o1" })).toBe(false);
  });
});
