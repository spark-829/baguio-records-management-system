// My settings: the preference cookie, its whitelist parser and the form parsers. Pure (no server imports) so tests can use it.
import type { DateFmt, TimeFmt } from "./labels";
import { hasCalendar, isAuditOnly } from "./role-scope";
import type { Role } from "./types";

export type { DateFmt, TimeFmt };

export const PREFS_COOKIE = "rms-prefs";
export const TEXT_COOKIE = "rms-text";
export const CONTRAST_COOKIE = "rms-contrast";
/** The My account menu fires this on window to open the assistant panel when its button is hidden. */
export const OPEN_ASSISTANT_EVENT = "rms:open-assistant";

export type Landing = "start" | "records" | "calendar" | "audit" | "access";
export type SortKey = "newest" | "due" | "updated";
export type TextSize = "normal" | "large";
/** null means follow the system setting (prefers-contrast). */
export type Contrast = "high" | "off" | null;

export type Prefs = {
  landing: Landing;
  rows: 50 | 100 | 200;
  sort: SortKey;
  alertKinds: { receive: boolean; due: boolean };
  dueDays: 2 | 3 | 5 | 7;
  assistant: boolean;
  dateFmt: DateFmt;
  timeFmt: TimeFmt;
};

export const ROWS = [50, 100, 200] as const;
export const SORTS: readonly SortKey[] = ["newest", "due", "updated"];
export const DUE_DAYS = [2, 3, 5, 7] as const;
export const DATE_FMTS: readonly DateFmt[] = ["medium", "dmy", "iso"];
export const TIME_FMTS: readonly TimeFmt[] = ["12", "24"];
const LANDINGS: readonly Landing[] = ["start", "records", "calendar", "audit", "access"];

export const DEFAULT_PREFS: Prefs = {
  landing: "start",
  rows: 50,
  sort: "newest",
  alertKinds: { receive: true, due: true },
  dueDays: 7,
  assistant: true,
  dateFmt: "medium",
  timeFmt: "12",
};

export const asText = (v: unknown): TextSize => (v === "large" ? "large" : "normal");
export const asContrast = (v: unknown): Contrast => (v === "high" ? "high" : v === "off" ? "off" : null);

/** Reads the cookie. Anything missing, too long, broken or saved for another user gives the defaults; each bad field falls back alone. */
export function parsePrefs(raw: string | null | undefined, uid: string): Prefs {
  const d = DEFAULT_PREFS;
  if (!raw || raw.length > 1000 || !uid) return { ...d, alertKinds: { ...d.alertKinds } };
  let o: unknown;
  try {
    o = JSON.parse(raw);
  } catch {
    return { ...d, alertKinds: { ...d.alertKinds } };
  }
  if (!o || typeof o !== "object" || Array.isArray(o)) return { ...d, alertKinds: { ...d.alertKinds } };
  const v = o as Record<string, unknown>;
  if (typeof v.uid !== "string" || !v.uid || v.uid !== uid) return { ...d, alertKinds: { ...d.alertKinds } };
  const kinds = Array.isArray(v.alertKinds) && v.alertKinds.every((k) => typeof k === "string") ? (v.alertKinds as string[]) : null;
  return {
    landing: LANDINGS.includes(v.landing as Landing) ? (v.landing as Landing) : d.landing,
    rows: (ROWS as readonly unknown[]).includes(v.rows) ? (v.rows as Prefs["rows"]) : d.rows,
    sort: SORTS.includes(v.sort as SortKey) ? (v.sort as SortKey) : d.sort,
    alertKinds: kinds ? { receive: kinds.includes("receive"), due: kinds.includes("due") } : { ...d.alertKinds },
    dueDays: (DUE_DAYS as readonly unknown[]).includes(v.dueDays) ? (v.dueDays as Prefs["dueDays"]) : d.dueDays,
    assistant: typeof v.assistant === "boolean" ? v.assistant : d.assistant,
    dateFmt: DATE_FMTS.includes(v.dateFmt as DateFmt) ? (v.dateFmt as DateFmt) : d.dateFmt,
    timeFmt: TIME_FMTS.includes(v.timeFmt as TimeFmt) ? (v.timeFmt as TimeFmt) : d.timeFmt,
  };
}

export function serializePrefs(uid: string, p: Prefs): string {
  return JSON.stringify({
    uid,
    landing: p.landing,
    rows: p.rows,
    sort: p.sort,
    alertKinds: [...(p.alertKinds.receive ? ["receive"] : []), ...(p.alertKinds.due ? ["due"] : [])],
    dueDays: p.dueDays,
    assistant: p.assistant,
    dateFmt: p.dateFmt,
    timeFmt: p.timeFmt,
  });
}

export type Who = { role: Role; is_auditor?: boolean | null; office_id?: string | null };
export type LandingOption = { key: Landing; label: string; href: string };

/** The start pages a person may choose: only routes their own navigation has. English labels; wrap in t() when rendering. */
export function landingOptions(who: Who): LandingOption[] {
  if (isAuditOnly(who))
    return [
      { key: "audit", label: "Audit log", href: "/admin/audit" },
      { key: "access", label: "Access history", href: "/admin/access" },
    ];
  if (who.role === "admin")
    return [
      { key: "start", label: "Security overview", href: "/" },
      { key: "records", label: "Records", href: "/records" },
    ];
  return [
    { key: "start", label: "Start screen (Dashboard)", href: "/" },
    { key: "records", label: "Records", href: "/records" },
    ...(hasCalendar(who) ? [{ key: "calendar" as const, label: "Calendar", href: "/calendar" }] : []),
  ];
}

/** The path for a saved choice, or the first allowed option when the role may not use it. Never free text. */
export function landingPath(key: Landing, who: Who): string {
  const opts = landingOptions(who);
  return (opts.find((o) => o.key === key) ?? opts[0]).href;
}

/** The alert bell shows for people with an office, except administrators. */
export const showsBell = (who: Who): boolean => Boolean(who.office_id) && who.role !== "admin";

const num = (v: FormDataEntryValue | null) => (typeof v === "string" && v.trim() !== "" ? Number(v) : NaN);

export function parseStartForm(fd: FormData, who: Who): Partial<Prefs> | null {
  const landing = fd.get("landing");
  if (!landingOptions(who).some((o) => o.key === landing)) return null;
  const out: Partial<Prefs> = { landing: landing as Landing };
  if (fd.has("rows")) {
    const rows = num(fd.get("rows"));
    if (!(ROWS as readonly number[]).includes(rows)) return null;
    out.rows = rows as Prefs["rows"];
  }
  if (fd.has("sort")) {
    const sort = fd.get("sort");
    if (!SORTS.includes(sort as SortKey)) return null;
    out.sort = sort as SortKey;
  }
  return out;
}

export function parseAlertsForm(fd: FormData): Partial<Prefs> | null {
  const days = num(fd.get("days"));
  if (!(DUE_DAYS as readonly number[]).includes(days)) return null;
  return { alertKinds: { receive: fd.get("receive") === "on", due: fd.get("due") === "on" }, dueDays: days as Prefs["dueDays"] };
}

export function parseAssistantForm(fd: FormData): Partial<Prefs> | null {
  return { assistant: fd.get("assistant") === "on" };
}

export function parseDateTimeForm(fd: FormData): Partial<Prefs> | null {
  const date = fd.get("date");
  const time = fd.get("time");
  if (!DATE_FMTS.includes(date as DateFmt) || !TIME_FMTS.includes(time as TimeFmt)) return null;
  return { dateFmt: date as DateFmt, timeFmt: time as TimeFmt };
}

export const dateOpts = (p: Pick<Prefs, "dateFmt" | "timeFmt">) => ({ date: p.dateFmt, time: p.timeFmt });

/** Checks for the change-password form. English keys; the action wraps them in t(). 8 is the app's minimum (admin/users/actions.ts). */
export function passwordErrors(current: string, next: string): { current?: string; next?: string } | null {
  const e: { current?: string; next?: string } = {};
  if (!current) e.current = "Enter your current password";
  if (next.length < 8) e.next = "Your new password must be at least 8 characters";
  else if (next === current) e.next = "Your new password must be different from the current one";
  return e.current || e.next ? e : null;
}
