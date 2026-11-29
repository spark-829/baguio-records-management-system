import Link from "next/link";
import { getT } from "@/lib/i18n/server";
import { dateLocale, type Lang } from "@/lib/i18n/core";
import { getSettings } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { fmtDate, fmtDateTime } from "@/lib/labels";
import type { Profile } from "@/lib/types";
import { EVENT_WORDS, HEALTH_BADGE, attentionItems, findingText, healthRows, parseSecuritySummary } from "@/lib/security-hub";
import { WINDOW_DAYS, hasData, openSeries, parseDaily, splitWindows, trendText, weekBuckets } from "@/lib/admin-dashboard";
import type { Better } from "@/lib/admin-dashboard";
import { labelIndexes, niceTicks, pct, pileText } from "@/lib/flow-analytics";
import { StatStrip, type StatItem } from "@/components/stat-strip";
import { DashboardTabs } from "@/components/section-tabs";
import { DayColumns, PairedColumns } from "./admin/analytics/charts";

function ScrollBox({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div tabIndex={0} role="region" aria-label={label} className="overflow-x-auto">
      {children}
    </div>
  );
}

const summaryCls = "inline-flex min-h-11 cursor-pointer items-center font-semibold text-brand-700 underline";
const linkCls = "inline-flex min-h-11 items-center font-semibold text-brand-700 underline";
const th = "px-3 py-2 font-semibold";

/** The administrator's home (Overview tab of the Dashboard): what needs action, system health, 4-week figures. Two RPCs feed the whole screen. */
export async function AdminDashboard({ me }: { me: Profile }) {
  if (me.role !== "admin") return null;
  const { t, lang } = await getT();
  const supabase = await createClient();
  const [sumRes, dayRes, settings] = await Promise.all([
    supabase.rpc("rms_admin_security_summary"),
    supabase.rpc("rms_admin_dashboard_daily", { p_days: WINDOW_DAYS }),
    getSettings(),
  ]);
  if (sumRes.error) console.error("rms_admin_security_summary failed", sumRes.error.message);
  if (dayRes.error) console.error("rms_admin_dashboard_daily failed", dayRes.error.message);
  const s = sumRes.error ? null : parseSecuritySummary(sumRes.data);
  const d = dayRes.error ? null : parseDaily(dayRes.data);

  const now = new Date();
  const fmt = (v: string) => fmtDateTime(v, lang);
  const items = s ? attentionItems(s, now, fmt, { passwordHelpOpen: d?.passwordHelpOpen }) : [];
  const finding = findingText(items.length);
  const health = s ? healthRows(s, now, fmt) : [];
  const asOf = fmtDateTime(s?.asOf || d?.asOf, lang);
  const period = t("4 weeks");

  const shortDay = (iso: string) =>
    new Intl.DateTimeFormat(dateLocale(lang as Lang), { month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(iso + "T00:00:00Z"));

  let body: React.ReactNode = null;
  if (d) {
    const { cur, prev, curSum: cs, prevSum: ps } = splitWindows(d.daily);
    const hasPrev = hasData(prev);
    const open = openSeries(cur, d.today, d.openNow);
    const tr = (value: number, prevVal: number | null, better: Better, against?: "previous" | "ago") => {
      const r = trendText(value, against === "ago" || hasPrev ? prevVal : null, better, against);
      return { text: t(r.key, { ...r.vars, period }), worse: r.tone === "worse" };
    };
    const accessTiles: StatItem[] = [
      { label: t("People who signed in"), value: d.signedInPeople, href: "/admin/access?event=login_success", trend: tr(d.signedInPeople, d.prevSignedInPeople, "neutral"), spark: cur.map((r) => r.signedIn) },
      { label: t("Wrong-password attempts"), value: cs.loginFailed, href: "/admin/access?event=login_failed", trend: tr(cs.loginFailed, ps.loginFailed, "lower"), spark: cur.map((r) => r.loginFailed) },
      { label: t("Confidential records opened"), value: cs.confidentialOpened, href: "/admin/access?event=view_record", trend: tr(cs.confidentialOpened, ps.confidentialOpened, "neutral"), spark: cur.map((r) => r.confidentialOpened) },
    ];
    const recordTiles: StatItem[] = [
      { label: t("Records logged"), value: cs.logged, href: "/admin/analytics?days=30", trend: tr(cs.logged, ps.logged, "neutral"), spark: cur.map((r) => r.logged) },
      { label: t("Records finished"), value: cs.finished, href: "/admin/analytics?days=30", trend: tr(cs.finished, ps.finished, "higher"), spark: cur.map((r) => r.finished) },
      { label: t("Open records now"), value: d.openNow, href: "/admin/analytics?days=30#open-title", trend: tr(d.openNow, open[0] ?? null, "lower", "ago"), spark: open },
    ];
    const weeks = weekBuckets(cur);
    const weekTicks = niceTicks(Math.max(0, ...weeks.flatMap((w) => [w.logged, w.finished])));
    const dayTicks = niceTicks(Math.max(0, ...cur.map((r) => r.afterHours)));
    const pile = pileText(cs.logged, cs.finished);
    const p = pct(cs.finishedOnTime, cs.finishedWithDue);
    const q = pct(ps.finishedOnTime, ps.finishedWithDue);
    const newestFirst = cur.map((r, i) => ({ r, o: open[i] })).reverse();
    const first = (rows: { day: string }[]) => (rows.length ? fmtDate(rows[0].day, lang) : "—");
    const last = (rows: { day: string }[]) => (rows.length ? fmtDate(rows[rows.length - 1].day, lang) : "—");

    body = (
      <>
        <section aria-labelledby="weeks-title" className="space-y-4">
          <div>
            <h2 id="weeks-title" className="text-lg font-bold">{t("Last 4 weeks")}</h2>
            <p className="text-sm text-slate-600">
              {t("{start} to {end}, compared with {pstart} to {pend}", { start: first(cur), end: last(cur), pstart: first(prev), pend: last(prev) })}
            </p>
          </div>
          <div className="space-y-2">
            <h3 className="font-semibold">{t("Sign-ins and access")}</h3>
            <StatStrip label={t("Sign-ins and access")} items={accessTiles} />
          </div>
          <div className="space-y-2">
            <h3 className="font-semibold">{t("Records")}</h3>
            <StatStrip label={t("Records")} items={recordTiles} />
          </div>
          <details>
            <summary className={summaryCls}>{t("Show the daily numbers")}</summary>
            <ScrollBox label={t("Show the daily numbers")}>
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-left text-slate-600">
                  <tr>
                    <th scope="col" className={th}>{t("Day")}</th>
                    <th scope="col" className={`${th} text-right`}>{t("People who signed in")}</th>
                    <th scope="col" className={`${th} text-right`}>{t("Wrong-password attempts")}</th>
                    <th scope="col" className={`${th} text-right`}>{t("Confidential records opened")}</th>
                    <th scope="col" className={`${th} text-right`}>{t("Records logged")}</th>
                    <th scope="col" className={`${th} text-right`}>{t("Records finished")}</th>
                    <th scope="col" className={`${th} text-right`}>{t("Open at end of day")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {newestFirst.map(({ r, o }) => (
                    <tr key={r.day}>
                      <th scope="row" className="px-3 py-2 text-left font-normal whitespace-nowrap">{fmtDate(r.day, lang)}</th>
                      <td className="px-3 py-2 text-right tabular-nums">{r.signedIn}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{r.loginFailed}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{r.confidentialOpened}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{r.logged}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{r.finished}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{o}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </ScrollBox>
          </details>
        </section>

        <div className="grid items-start gap-6 lg:grid-cols-12">
          <section className="card min-w-0 lg:col-span-6" aria-labelledby="keepup-title">
            <div className="border-b border-line px-4 py-3 sm:px-5">
              <h2 id="keepup-title" className="text-lg font-bold">{t("Is the system keeping up?")}</h2>
              <p className="mt-1 text-lg font-semibold">{t(pile.key, pile.vars)}</p>
              {p !== null && (
                <p className="text-sm">
                  {t("{p} of finished records were on time (previous 4 weeks: {q}).", { p: `${p}%`, q: q === null ? "—" : `${q}%` })}
                </p>
              )}
            </div>
            <div className="space-y-4 px-4 py-4 sm:px-5">
              {cs.logged === 0 && cs.finished === 0 ? (
                <p className="text-sm text-slate-600">{t("Nothing was logged or finished in the last 4 weeks.")}</p>
              ) : (
                <>
                  <p className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
                    <span className="inline-flex items-center gap-2"><span aria-hidden="true" className="inline-block h-3 w-6 bg-brand-700" />{t("Logged")}</span>
                    <span className="inline-flex items-center gap-2"><span aria-hidden="true" className="inline-block h-3 w-6 border border-brand-700 bg-brand-200" />{t("Finished")}</span>
                  </p>
                  <PairedColumns
                    points={weeks}
                    ticks={weekTicks}
                    labels={labelIndexes(weeks.length, 4).map((i) => ({ index: i, text: shortDay(weeks[i].start) }))}
                    titles={{ logged: t("Logged"), finished: t("Finished") }}
                  />
                  <details>
                    <summary className={summaryCls}>{t("Show the numbers")}</summary>
                    <ScrollBox label={t("Is the system keeping up?")}>
                      <table className="w-full text-sm">
                        <thead className="bg-slate-50 text-left text-slate-600">
                          <tr>
                            <th scope="col" className={th}>{t("Week of")}</th>
                            <th scope="col" className={`${th} text-right`}>{t("Logged")}</th>
                            <th scope="col" className={`${th} text-right`}>{t("Finished")}</th>
                            <th scope="col" className={`${th} text-right`}>{t("Difference")}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-line">
                          {weeks.map((w) => (
                            <tr key={w.start}>
                              <th scope="row" className="px-3 py-2 text-left font-normal whitespace-nowrap">{shortDay(w.start)}</th>
                              <td className="px-3 py-2 text-right tabular-nums">{w.logged}</td>
                              <td className="px-3 py-2 text-right tabular-nums">{w.finished}</td>
                              <td className="px-3 py-2 text-right tabular-nums">{w.logged - w.finished > 0 ? "+" : ""}{w.logged - w.finished}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </ScrollBox>
                  </details>
                </>
              )}
            </div>
            <p className="border-t border-line px-4 py-1 sm:px-5">
              <Link prefetch={false} href="/admin/analytics?days=30" className={linkCls}>{t("See where records get stuck")}</Link>
            </p>
          </section>

          <section className="card min-w-0 lg:col-span-6" aria-labelledby="afterhours-title">
            <div className="border-b border-line px-4 py-3 sm:px-5">
              <h2 id="afterhours-title" className="text-lg font-bold">{t("Opened after office hours")}</h2>
              <p className="mt-1 text-lg font-semibold">
                {cs.afterHours === 0
                  ? t("No records were opened outside office hours in the last 4 weeks.")
                  : cs.afterHours === 1
                    ? t("1 record was opened outside office hours ({m} in the previous 4 weeks).", { m: ps.afterHours })
                    : t("{n} records were opened outside office hours ({m} in the previous 4 weeks).", { n: cs.afterHours, m: ps.afterHours })}
              </p>
              <p className="text-sm text-slate-600">{t("Office hours: 7 AM to 7 PM, Monday to Friday.")}</p>
            </div>
            {cs.afterHours > 0 && (
              <div className="space-y-4 px-4 py-4 sm:px-5">
                <DayColumns
                  values={cur.map((r) => r.afterHours)}
                  ticks={dayTicks}
                  labels={labelIndexes(cur.length, 4).map((i) => ({ index: i, text: shortDay(cur[i].day) }))}
                />
                <details>
                  <summary className={summaryCls}>{t("Show the numbers")}</summary>
                  <ScrollBox label={t("Opened after office hours")}>
                    <table className="w-full text-sm">
                      <thead className="bg-slate-50 text-left text-slate-600">
                        <tr>
                          <th scope="col" className={th}>{t("Day")}</th>
                          <th scope="col" className={`${th} text-right`}>{t("Opened after office hours")}</th>
                          <th scope="col" className={`${th} text-right`}>{t("Files downloaded")}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line">
                        {[...cur].reverse().map((r) => (
                          <tr key={r.day}>
                            <th scope="row" className="px-3 py-2 text-left font-normal whitespace-nowrap">{fmtDate(r.day, lang)}</th>
                            <td className="px-3 py-2 text-right tabular-nums">{r.afterHours}</td>
                            <td className="px-3 py-2 text-right tabular-nums">{r.downloads}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </ScrollBox>
                </details>
              </div>
            )}
            <p className="border-t border-line px-4 py-1 sm:px-5">
              <Link prefetch={false} href="/admin/access?event=view_record" className={linkCls}>{t("See in Access history")}</Link>
            </p>
          </section>
        </div>
      </>
    );
  }

  return (
    <div className="space-y-6">
      <div className="space-y-4">
        <DashboardTabs current="overview" t={t} />
        <div>
          <h1 className="text-2xl font-bold">{t("Dashboard")}</h1>
          {(s || d) && <p className="mt-1 text-sm text-slate-600">{t("Today and the last 4 weeks · as of {time}", { time: asOf })}</p>}
        </div>
      </div>

      {!s && (
        <div role="alert" className="rounded-lg border border-red-300 bg-red-50 p-4">
          <p className="font-semibold text-red-800">{t("The security summary could not load. Try again in a minute.")}</p>
          <Link href="/" className="btn-secondary mt-3">{t("Try again")}</Link>
        </div>
      )}

      {s && (
        <>
          <p className="text-lg text-ink">{t(finding.key, finding.vars)}</p>

          <div className="grid items-start gap-6 lg:grid-cols-12">
            <section className="card min-w-0 lg:col-span-8" aria-labelledby="attention-title">
              <div className="border-b border-line px-4 py-3 sm:px-5">
                <h2 id="attention-title" className="text-lg font-bold">{t("Needs your action")}</h2>
                <p className="text-sm text-slate-600">{t("Most urgent first. Each item links to the page where you can act.")}</p>
              </div>
              {items.length === 0 ? (
                <div className="grid gap-2 px-4 py-3 sm:grid-cols-[auto_1fr] sm:items-center sm:px-5">
                  <span className="badge bg-emerald-100 text-emerald-900 justify-self-start">{t("All clear")}</span>
                  <span>{t("Nothing needs your attention. Checked at {time}.", { time: asOf })}</span>
                </div>
              ) : (
                <ul className="divide-y divide-line">
                  {items.map((it, i) => (
                    <li key={i} className="grid gap-2 px-4 py-3 sm:grid-cols-[auto_1fr_auto] sm:items-center sm:gap-4 sm:px-5">
                      <span className={`badge justify-self-start ${it.tone === "act" ? "bg-red-100 text-red-800" : "bg-amber-100 text-amber-900"}`}>
                        {t(it.tone === "act" ? "Act now" : "Check")}
                      </span>
                      <span className="min-w-0 break-words">{t(it.key, it.vars)}</span>
                      <Link prefetch={false} href={it.href} className={linkCls}>{t(it.linkKey)}</Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="card min-w-0 lg:col-span-4" aria-labelledby="health-title">
              <h2 id="health-title" className="border-b border-line px-4 py-3 text-lg font-bold sm:px-5">{t("System health")}</h2>
              <dl className="divide-y divide-line">
                {health.map((h) => (
                  <div key={h.name} className="px-4 py-2 sm:px-5">
                    <dt>
                      <Link prefetch={false} href={h.href} className={linkCls}>{t(h.name)}</Link>
                    </dt>
                    <dd className="pb-1">
                      <span className={`badge ${HEALTH_BADGE[h.tone].cls}`}>{t(HEALTH_BADGE[h.tone].word)}</span>
                      <span className="mt-1 block text-sm text-slate-600">{t(h.key, h.vars)}</span>
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          </div>
        </>
      )}

      {!d && (
        <div role="alert" className="rounded-lg border border-red-300 bg-red-50 p-4">
          <p className="font-semibold text-red-800">{t("The 4-week figures could not load. Try again in a minute.")}</p>
          <Link href="/" className="btn-secondary mt-3">{t("Try again")}</Link>
        </div>
      )}

      {body}

      <div className="grid items-start gap-6 lg:grid-cols-12">
        {s && (
          <section className="card min-w-0 lg:col-span-8" aria-labelledby="events-title">
            <div className="border-b border-line px-4 py-3 sm:px-5">
              <h2 id="events-title" className="text-lg font-bold">{t("Recent security events")}</h2>
              <p className="text-sm text-slate-600">{t("Sign-ins, lockouts and downloads, newest first.")}</p>
            </div>
            {s.events.length === 0 ? (
              <p className="px-4 py-6 text-sm text-slate-600 sm:px-5">{t("No security events in the last 24 hours.")}</p>
            ) : (
              <div tabIndex={0} role="region" aria-label={t("Recent security events")} className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-left text-slate-600">
                    <tr>
                      <th scope="col" className="px-4 py-2 font-semibold sm:px-5">{t("When")}</th>
                      <th scope="col" className="px-3 py-2 font-semibold">{t("Who")}</th>
                      <th scope="col" className="px-3 py-2 font-semibold whitespace-nowrap">{t("What happened")}</th>
                      <th scope="col" className="px-3 py-2 font-semibold">{t("IP address")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {s.events.map((e, i) => (
                      <tr key={i}>
                        <td className="whitespace-nowrap px-4 py-2 sm:px-5">{fmtDateTime(e.at, lang)}</td>
                        <td className="px-3 py-2">{e.who || "—"}</td>
                        <td className="px-3 py-2">{EVENT_WORDS[e.event] ? t(EVENT_WORDS[e.event]) : e.event}</td>
                        <td className="px-3 py-2 font-mono">{e.ip ?? "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="border-t border-line px-4 py-1 sm:px-5">
              <Link prefetch={false} href="/admin/access" className={linkCls}>{t("See all in Access history")}</Link>
            </p>
          </section>
        )}

        <section className={`card min-w-0 ${s ? "lg:col-span-4" : "lg:col-span-12"}`} aria-labelledby="rules-title">
          <h2 id="rules-title" className="border-b border-line px-4 py-3 text-lg font-bold sm:px-5">{t("Sign-in rules")}</h2>
          <dl className="divide-y divide-line">
            <div className="px-4 py-3 sm:px-5">
              <dt className="text-sm font-semibold text-slate-600">{t("Account lockout")}</dt>
              <dd>{t("After {n} wrong passwords, for {m} minutes", { n: settings.lockoutThreshold, m: settings.lockoutMinutes })}</dd>
            </div>
            <div className="px-4 py-3 sm:px-5">
              <dt className="text-sm font-semibold text-slate-600">{t("Automatic sign-out")}</dt>
              <dd>{t("After {n} minutes of no activity", { n: settings.idleTimeoutMinutes })}</dd>
            </div>
          </dl>
          <p className="border-t border-line px-4 py-1 sm:px-5">
            <Link prefetch={false} href="/admin/settings" className={linkCls}>{t("Change in Settings")}</Link>
          </p>
        </section>
      </div>
    </div>
  );
}
