// My recent activity: parse rms_my_activity rows and turn them into short sentences. Pure.
import { deviceLabel } from "./signin-extras";

export type ActivityRow = { at: string; kind: string; tracking_no: string | null; office: string | null; ip: string | null; user_agent: string | null };

const str = (x: unknown) => (typeof x === "string" && x ? x : null);

export function parseActivity(data: unknown): ActivityRow[] {
  if (!Array.isArray(data)) return [];
  const out: ActivityRow[] = [];
  for (const r of data as unknown[]) {
    if (!r || typeof r !== "object") continue;
    const o = r as Record<string, unknown>;
    if (typeof o.at !== "string" || Number.isNaN(Date.parse(o.at))) continue;
    out.push({ at: o.at, kind: String(o.kind ?? ""), tracking_no: str(o.tracking_no), office: str(o.office), ip: str(o.ip), user_agent: str(o.user_agent) });
  }
  return out;
}

/** An English key for t() plus its variables. */
export function activityText(r: ActivityRow): { key: string; vars?: Record<string, string> } {
  const no = r.tracking_no;
  switch (r.kind) {
    case "login_success": return { key: "Signed in" };
    case "login_failed": return { key: "Wrong password" };
    case "account_locked": return { key: "Account locked after too many wrong passwords" };
    case "logout": return { key: "Signed out" };
    case "idle_logout": return { key: "Signed out after no activity" };
    case "mfa_verified": return { key: "Entered the two-step sign-in code" };
    case "view_record": return no ? { key: "Opened {no}", vars: { no } } : { key: "Opened a record" };
    case "download": return no ? { key: "Downloaded a file from {no}", vars: { no } } : { key: "Downloaded a file" };
    case "registered": return { key: "Registered {no}", vars: { no: no ?? "" } };
    case "forwarded":
      if (no && r.office) return { key: "Forwarded {no} to {office}", vars: { no, office: r.office } };
      return { key: "Forwarded {no}", vars: { no: no ?? "" } };
    case "received": return { key: "Received {no}", vars: { no: no ?? "" } };
    case "route_other": return { key: "Updated {no}", vars: { no: no ?? "" } };
    case "password_changed": return { key: "Changed your password" };
    case "signout_others": return { key: "Signed out of all other devices" };
    default: return { key: "Other activity" };
  }
}

/** "Chrome on Windows · 203.0.113.4" (either part may be missing). */
export function activityDetail(r: ActivityRow): string {
  return [r.user_agent ? deviceLabel(r.user_agent) : null, r.ip || null].filter(Boolean).join(" · ");
}

const DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" });
export const manilaDay = (iso: string) => DAY.format(new Date(iso));

/** Groups rows (already newest first) by Manila day, in input order. `today` is Manila "YYYY-MM-DD". */
export function groupByDay(rows: ActivityRow[], today: string): { day: string; when: "today" | "yesterday" | null; rows: ActivityRow[] }[] {
  const y = new Date(`${today}T00:00:00Z`);
  y.setUTCDate(y.getUTCDate() - 1);
  const yesterday = y.toISOString().slice(0, 10);
  const groups: { day: string; when: "today" | "yesterday" | null; rows: ActivityRow[] }[] = [];
  for (const r of rows) {
    const day = manilaDay(r.at);
    let g = groups.find((x) => x.day === day);
    if (!g) {
      g = { day, when: day === today ? "today" : day === yesterday ? "yesterday" : null, rows: [] };
      groups.push(g);
    }
    g.rows.push(r);
  }
  return groups;
}
