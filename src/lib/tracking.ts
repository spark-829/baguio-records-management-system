import type { Direction, Status } from "./types";
import type { ServiceStep } from "./charter";

/** Delivery-style tracking for one record, built only from the history rows the page already reads (no extra query). */

export type TrackOffice = { id: string; code: string; name: string };
export type TrackRoute = {
  id: string;
  status: Status;
  created_at: string;
  from_office: TrackOffice | null;
  to_office: TrackOffice | null;
};

/** One visit of the record to an office. An office visited twice gets two stops. */
export type Stop = {
  office: TrackOffice;
  /** When it was logged here (first stop only) */
  loggedAt: string | null;
  /** When the previous office sent it here, and which office */
  sentAt: string | null;
  sentFrom: TrackOffice | null;
  receivedAt: string | null;
  /** First time each finishing status (done, sent out, filed away) was reached here, in order */
  finishes: { status: Status; at: string }[];
  /** When it was sent on, and to which office */
  leftAt: string | null;
  sentTo: TrackOffice | null;
};

const FINISHED: Status[] = ["completed", "released", "archived"];

/** Offices the record passed through, oldest first; the last stop is where it is now. Routes must be oldest first. */
export function buildStops(routes: TrackRoute[], rec: { created_at: string; origin_office: TrackOffice | null; current_office: TrackOffice | null }): Stop[] {
  const stops: Stop[] = [];
  const open = (office: TrackOffice, at: Partial<Stop>) =>
    stops.push({ office, loggedAt: null, sentAt: null, sentFrom: null, receivedAt: null, finishes: [], leftAt: null, sentTo: null, ...at });
  for (const r of routes) {
    const moved = r.status === "forwarded" && r.from_office && r.to_office && r.from_office.id !== r.to_office.id;
    if (!stops.length) {
      const first = (moved ? r.from_office : r.to_office ?? r.from_office) ?? rec.origin_office;
      if (!first) continue;
      open(first, { loggedAt: rec.created_at });
    }
    const last = stops[stops.length - 1];
    if (moved) {
      last.leftAt = r.created_at;
      last.sentTo = r.to_office;
      open(r.to_office!, { sentAt: r.created_at, sentFrom: r.from_office });
    } else if (r.status === "received") {
      last.receivedAt ??= r.created_at;
    } else if (FINISHED.includes(r.status)) {
      if (!last.finishes.some((f) => f.status === r.status)) last.finishes.push({ status: r.status, at: r.created_at });
    }
  }
  if (!stops.length) {
    const here = rec.current_office ?? rec.origin_office;
    if (here) open(here, { loggedAt: rec.created_at });
  }
  return stops;
}

/** When the record reached a stop: sent here, or logged here for the first stop. */
export function arrivedAt(s: Stop): string {
  return (s.sentAt ?? s.loggedAt)!;
}

export type StageKey = "logged" | "sent" | "received" | "action" | "done";
export const STAGES: { key: StageKey; label: string; statuses: Status[] }[] = [
  { key: "logged", label: "Logged", statuses: ["registered"] },
  { key: "sent", label: "On the way", statuses: ["forwarded"] },
  { key: "received", label: "Received", statuses: ["received"] },
  { key: "action", label: "Being worked on", statuses: ["under_action"] },
  { key: "done", label: "Done", statuses: FINISHED },
];

export type Stage = { key: StageKey; label: string; state: "done" | "current" | "todo"; at: string | null };

export function stageIndex(status: Status): number {
  const i = STAGES.findIndex((s) => s.statuses.includes(status));
  return i < 0 ? 0 : i;
}

/**
 * The progress bar across the top (like a parcel tracker): stages before the current one are done,
 * with the latest time each was entered on the way to the current stage; skipped stages are done with no time.
 * Notes repeat the status, so only rows that enter a stage (or send to another office) count.
 * A finished record shows every stage done.
 */
export function stages(routes: TrackRoute[], status: Status, createdAt: string): Stage[] {
  const cur = stageIndex(status);
  const finished = FINISHED.includes(status);
  const entries = routes.filter((r, i) => {
    if (i === 0) return true;
    if (r.status === "forwarded" && r.from_office && r.to_office && r.from_office.id !== r.to_office.id) return true;
    return stageIndex(r.status) !== stageIndex(routes[i - 1].status);
  });
  const latest = (statuses: Status[], upTo?: string) =>
    entries.filter((r) => statuses.includes(r.status) && (!upTo || r.created_at <= upTo)).at(-1)?.created_at ?? null;
  const curAt = latest(STAGES[cur].statuses) ?? (cur === 0 ? createdAt : null);
  return STAGES.map((s, i) => {
    if (i > cur) return { key: s.key, label: s.label, state: "todo", at: null };
    if (i === cur) return { key: s.key, label: s.label, state: finished ? "done" : "current", at: curAt };
    return { key: s.key, label: s.label, state: "done", at: latest(s.statuses, curAt ?? undefined) ?? (i === 0 ? createdAt : null) };
  });
}

export type NextStep =
  | { kind: "receive"; office: string }
  | { kind: "charter"; n: number; action: string; by: string | null }
  | { kind: "more"; n: number }
  | { kind: "work" }
  | { kind: "finish" }
  | { kind: "send_out" }
  | { kind: "file" }
  | { kind: "decide_route" };

/** What is still to happen, in order. Only steps the record itself says are known: charter steps, the receive after a send, and the usual last steps. */
export function nextSteps(o: { status: Status; direction: Direction; currentOffice: string; charter: ServiceStep[] | null; max?: number }): NextStep[] {
  const max = o.max ?? 3;
  const out: NextStep[] = [];
  if (o.status === "archived") return out;
  if (o.status === "forwarded") out.push({ kind: "receive", office: o.currentOffice });
  const open = !FINISHED.includes(o.status);
  if (open) {
    const todo = (o.charter ?? []).filter((s) => !s.done_at);
    if (todo.length) {
      for (const s of todo.slice(0, max)) out.push({ kind: "charter", n: s.n, action: s.action, by: s.by });
      if (todo.length > max) out.push({ kind: "more", n: todo.length - max });
    } else if (o.status !== "under_action") out.push({ kind: "work" });
    out.push({ kind: "finish" });
  }
  if (o.direction === "outgoing" && o.status !== "released") out.push({ kind: "send_out" });
  out.push({ kind: "file" });
  if (open) out.push({ kind: "decide_route" });
  return out;
}

/** Calendar time between two moments, for "Stayed 2 d 4 h" lines. Keys are English phrases for t(). */
export function spanText(fromIso: string, toIso: string): { key: "{d} d {h} h" | "{h} h {m} min" | "{m} min"; vars: Record<string, number> } {
  const mins = Math.max(0, Math.round((Date.parse(toIso) - Date.parse(fromIso)) / 60000));
  if (mins >= 1440) return { key: "{d} d {h} h", vars: { d: Math.floor(mins / 1440), h: Math.floor((mins % 1440) / 60) } };
  if (mins >= 60) return { key: "{h} h {m} min", vars: { h: Math.floor(mins / 60), m: mins % 60 } };
  return { key: "{m} min", vars: { m: mins } };
}
