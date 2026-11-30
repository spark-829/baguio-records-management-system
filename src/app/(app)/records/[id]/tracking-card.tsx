import { getT } from "@/lib/i18n/server";
import { STATUS_LABEL, fmtDate, fmtDateTime, fmtTime, type DateOpts } from "@/lib/labels";
import { arrivedAt, buildStops, nextSteps, spanText, stages as buildStages, type NextStep, type Stop, type TrackOffice, type TrackRoute } from "@/lib/tracking";
import type { ServiceStep } from "@/lib/charter";
import type { Direction, Status } from "@/lib/types";

/**
 * Parcel-style tracking (Shopee, Lazada, J&T): a progress bar of stages with times, then the offices the record
 * passed through, newest first, with the office holding it now highlighted and the known next steps above it.
 * Built from the history rows the page already reads, so it costs no extra query.
 */
export async function TrackingCard({
  routes,
  rec,
  charter,
  df,
}: {
  /** History rows, oldest first */
  routes: TrackRoute[];
  rec: { status: Status; direction: Direction; created_at: string; origin_office: TrackOffice | null; current_office: TrackOffice | null };
  charter: ServiceStep[] | null;
  df: DateOpts;
}) {
  const { t, lang } = await getT();
  const nowIso = new Date().toISOString();
  const stops = buildStops(routes, rec);
  if (!stops.length) return null;
  const stageList = buildStages(routes, rec.status, rec.created_at);
  const curIdx = Math.max(0, stageList.findIndex((s) => s.state === "current"));
  const finished = stageList.every((s) => s.state === "done");
  const shownIdx = finished ? stageList.length - 1 : curIdx;
  const here = stops[stops.length - 1];
  const past = stops.slice(0, -1).reverse();
  const open = !finished && rec.status !== "archived";
  const onTheWay = rec.status === "forwarded" && !here.receivedAt;
  const next = nextSteps({ status: rec.status, direction: rec.direction, currentOffice: here.office.name, charter });
  const steps = next.filter((s) => s.kind !== "decide_route");
  const decide = next.some((s) => s.kind === "decide_route");
  const dt = (iso: string) => <time dateTime={iso} className="whitespace-nowrap tabular-nums">{fmtDateTime(iso, lang, df)}</time>;
  const span = (a: string, b: string) => { const s = spanText(a, b); return t(s.key, s.vars); };
  const stepText = (s: NextStep) => {
    switch (s.kind) {
      case "receive": return t("{office} marks it received when the paper arrives", { office: s.office });
      case "charter": return <>{t("Step {n}: {action}", { n: s.n, action: s.action })}{s.by && <span className="text-slate-600"> ({s.by})</span>}</>;
      case "more": return t("and {n} more charter steps", { n: s.n });
      case "work": return t("The office works on it");
      case "finish": return t("Marked done");
      case "send_out": return t("Sent out by the City");
      case "file": return t("Filed away by the Records Section");
      default: return null;
    }
  };

  const StopLines = ({ s, current }: { s: Stop; current: boolean }) => (
    <ul className="mt-1 space-y-0.5 text-sm text-slate-700">
      {s.loggedAt && <li>{t("Logged here")} · {dt(s.loggedAt)}</li>}
      {s.sentAt && <li>{t("Sent here by {office}", { office: s.sentFrom?.name ?? "—" })} · {dt(s.sentAt)}</li>}
      {s.receivedAt && <li>{t("Received")} · {dt(s.receivedAt)}</li>}
      {s.finishes.map((f) => <li key={f.status}>{t(STATUS_LABEL[f.status])} · {dt(f.at)}</li>)}
      {s.leftAt && <li>{t("Sent to {office}", { office: s.sentTo?.name ?? "—" })} · {dt(s.leftAt)}</li>}
      {s.leftAt ? (
        <li className="text-slate-600">{t("Stayed {time}", { time: span(arrivedAt(s), s.leftAt) })}</li>
      ) : current && open ? (
        <li className="font-medium text-ink">
          {onTheWay ? t("Waiting to be received for {time}", { time: span(arrivedAt(s), nowIso) }) : t("Here for {time}", { time: span(arrivedAt(s), nowIso) })}
        </li>
      ) : null}
    </ul>
  );

  const PastStop = ({ s, last }: { s: Stop; last: boolean }) => (
    <li className={`relative ml-2 pl-6 ${last ? "" : "border-l-2 border-slate-300 pb-4"}`}>
      <span aria-hidden className="absolute -left-[7px] top-1.5 h-3 w-3 rounded-full bg-slate-400 ring-4 ring-white" />
      <p className="font-semibold text-slate-800">{s.office.name}</p>
      <StopLines s={s} current={false} />
    </li>
  );
  const foldAt = 3;
  const shownPast = past.length > foldAt + 1 ? past.slice(0, foldAt) : past;
  const hiddenPast = past.length > foldAt + 1 ? past.slice(foldAt) : [];

  return (
    <section className="card p-4" aria-labelledby="track-h">
      <h2 id="track-h" className="font-semibold">{t("Tracking")}</h2>
      <p className="mb-4 text-sm text-slate-600">{t("Where this record has been, where it is now, and what comes next. Times are Philippine time.")}</p>

      {/* Phones: one line and a short bar */}
      <div className="mb-5 sm:hidden">
        <p className="font-medium">{t("Step {n} of {total}: {stage}", { n: shownIdx + 1, total: stageList.length, stage: t(stageList[shownIdx].label) })}</p>
        <div aria-hidden className="mt-2 grid grid-cols-5 gap-1">
          {stageList.map((s) => <span key={s.key} className={`h-2 rounded-full ${s.state === "todo" ? "bg-slate-200" : "bg-brand-700"}`} />)}
        </div>
        {stageList[shownIdx].at && <p className="mt-1 text-sm text-slate-600">{dt(stageList[shownIdx].at!)}</p>}
      </div>

      {/* Wider screens: the stage bar */}
      <ol className="mb-6 hidden grid-cols-5 sm:grid" aria-label={t("Progress")}>
        {stageList.map((s, i) => (
          <li key={s.key} className="relative flex flex-col items-center px-1 text-center" aria-current={s.state === "current" ? "step" : undefined}>
            {i > 0 && <span aria-hidden className={`absolute right-1/2 top-[18px] h-1 w-full -translate-y-1/2 ${s.state === "todo" ? "bg-slate-200" : "bg-brand-700"}`} />}
            <span
              aria-hidden
              className={`relative z-10 flex h-9 w-9 items-center justify-center rounded-full border-2 ${
                s.state === "done" ? "border-brand-700 bg-brand-700 text-white" : s.state === "current" ? "border-brand-700 bg-white ring-4 ring-brand-100" : "border-slate-300 bg-white text-slate-600"
              }`}
            >
              {s.state === "done" ? (
                <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="m3.5 8.5 3 3 6-7" /></svg>
              ) : s.state === "current" ? (
                <span className="h-3 w-3 rounded-full bg-brand-700" />
              ) : (
                <span className="text-sm font-semibold">{i + 1}</span>
              )}
            </span>
            <span className={`mt-2 text-sm ${s.state === "current" ? "font-bold text-brand-700" : s.state === "done" ? "font-medium text-ink" : "text-slate-600"}`}>{t(s.label)}</span>
            <span className="sr-only">{t(s.state === "done" ? "done" : s.state === "current" ? "now" : "not yet")}</span>
            {s.at && (
              <time dateTime={s.at} className="text-sm tabular-nums text-slate-600">
                {fmtDate(s.at, lang, df)}
                <br />
                {fmtTime(s.at, lang, df)}
              </time>
            )}
          </li>
        ))}
      </ol>

      <h3 className="mb-3 text-[17px] font-semibold">{t("Offices it passes through")}</h3>
      <ol>
        {(steps.length > 0 || decide) && (
          <li className="relative ml-2 border-l-2 border-dashed border-slate-300 pb-4 pl-6">
            <span aria-hidden className="absolute -left-[9px] top-1 h-4 w-4 rounded-full border-2 border-dashed border-slate-400 bg-white" />
            <p className="font-semibold text-slate-700">{t("Next")}</p>
            {steps.length > 0 && (
              <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm text-slate-700">
                {steps.map((s, i) => <li key={i}>{stepText(s)}</li>)}
              </ul>
            )}
            {decide && <p className="mt-1 text-sm text-slate-600">{t("The office holding it chooses the next office, if any.")}</p>}
          </li>
        )}
        <li className={`relative ml-2 pl-6 ${past.length ? "border-l-2 border-brand-700 pb-4" : ""}`} aria-current="location">
          <span aria-hidden className="absolute -left-[11px] top-3 h-5 w-5 rounded-full bg-brand-700 ring-4 ring-brand-100" />
          <div className="rounded-lg bg-brand-50 p-3">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-bold text-ink">{here.office.name}</p>
              <span className={`badge ring-1 ${onTheWay ? "bg-amber-50 text-amber-900 ring-amber-200" : "bg-white text-brand-700 ring-brand-600"}`}>
                {t(!open ? "Finished here" : onTheWay ? "On the way here" : "Here now")}
              </span>
            </div>
            <StopLines s={here} current />
          </div>
        </li>
        {shownPast.map((s, i) => <PastStop key={`${s.office.id}-${arrivedAt(s)}`} s={s} last={i === shownPast.length - 1 && !hiddenPast.length} />)}
        {hiddenPast.length > 0 && (
          <li className="relative ml-2 pl-6">
            <details>
              <summary className="min-h-11 cursor-pointer py-2 text-sm font-semibold text-brand-700">{t("Show {n} earlier offices", { n: hiddenPast.length })}</summary>
              <ol className="-ml-8 mt-2">
                {hiddenPast.map((s, i) => <PastStop key={`${s.office.id}-${arrivedAt(s)}`} s={s} last={i === hiddenPast.length - 1} />)}
              </ol>
            </details>
          </li>
        )}
      </ol>
    </section>
  );
}
