import Link from "next/link";
import { getT } from "@/lib/i18n/server";
import type { Lang } from "@/lib/i18n/core";
import { createClient } from "@/lib/supabase/server";
import { fmtDateTime } from "@/lib/labels";
import type { Profile } from "@/lib/types";
import { HEALTH_BADGE, attentionItems, healthRows, healthSummary, parseSecuritySummary } from "@/lib/security-hub";
import { parseReport, reportParams } from "@/lib/admin-dashboard";
import { DashboardTabs } from "@/components/section-tabs";
import { PrintButton } from "./records/[id]/slip/print-button";
import { RecordsReport } from "./records-report";
import { linkCls, summaryCls } from "./report-charts";

/** The administrator's home (Overview tab of the Dashboard): what needs action, system health, and the filtered Records report. Two RPCs feed the whole screen. */
export async function AdminDashboard({ me, sp }: { me: Profile; sp: Record<string, string | string[] | undefined> }) {
  if (me.role !== "admin") return null;
  const { t, lang } = await getT();
  const supabase = await createClient();
  const params = reportParams(sp);
  const [sumRes, repRes] = await Promise.all([
    supabase.rpc("rms_admin_security_summary"),
    supabase.rpc("rms_admin_dashboard_report", { p_days: params.range, p_office: params.office, p_tx: params.tx }),
  ]);
  if (sumRes.error) console.error("rms_admin_security_summary failed", sumRes.error.message);
  if (repRes.error) console.error("rms_admin_dashboard_report failed", repRes.error.message);
  const s = sumRes.error ? null : parseSecuritySummary(sumRes.data);
  const r = repRes.error ? null : parseReport(repRes.data);

  const now = new Date();
  const fmt = (v: string) => fmtDateTime(v, lang);
  const items = s ? attentionItems(s, now, fmt, { passwordHelpOpen: r?.passwordHelpOpen }) : [];
  const health = s ? healthRows(s, now, fmt) : [];
  const hs = healthSummary(health);
  const asOf = fmtDateTime(s?.asOf || r?.asOf, lang);

  const row = (it: (typeof items)[number], i: number, pad: string) => (
    <li key={i} className={`grid gap-2 py-3 sm:grid-cols-[auto_1fr_auto] sm:items-center sm:gap-4 ${pad}`}>
      <span className={`badge justify-self-start ${it.tone === "act" ? "bg-red-100 text-red-800" : "bg-amber-100 text-amber-900"}`}>
        {t(it.tone === "act" ? "Act now" : "Check")}
      </span>
      <span className="min-w-0 break-words">{t(it.key, it.vars)}</span>
      <Link prefetch={false} href={it.href} className={linkCls}>{t(it.linkKey)}</Link>
    </li>
  );

  return (
    <div className="space-y-6">
      <div className="no-print"><DashboardTabs current="overview" t={t} /></div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="print-only text-xs font-semibold">{t("City Government of Baguio · Records Management System (demo)")}</p>
          <h1 className="text-2xl font-bold">{t("Dashboard")}</h1>
          {(s || r) && <p className="mt-1 text-sm text-slate-600">{t("As of {time}", { time: asOf })}</p>}
        </div>
        <div className="no-print"><PrintButton label="Print report" /></div>
      </div>

      {!s && (
        <div role="alert" className="rounded-lg border border-red-300 bg-red-50 p-4">
          <p className="font-semibold text-red-800">{t("The security summary could not load. Try again in a minute.")}</p>
          <Link href="/" className="btn-secondary mt-3">{t("Try again")}</Link>
        </div>
      )}

      {s && (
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
              <>
                <ul className="divide-y divide-line">{items.slice(0, 3).map((it, i) => row(it, i, "px-4 sm:px-5"))}</ul>
                {items.length > 3 && (
                  <details className="border-t border-line px-4 sm:px-5">
                    <summary className={summaryCls}>{t("Show {n} more", { n: items.length - 3 })}</summary>
                    <ul className="divide-y divide-line">{items.slice(3).map((it, i) => row(it, i, ""))}</ul>
                  </details>
                )}
              </>
            )}
          </section>

          <section className="card min-w-0 lg:col-span-4" aria-labelledby="health-title">
            <h2 id="health-title" className="border-b border-line px-4 py-3 text-lg font-bold sm:px-5">{t("System health")}</h2>
            <div className="px-4 py-3 sm:px-5">
              <span className={`badge ${HEALTH_BADGE[hs.tone].cls}`}>{t(HEALTH_BADGE[hs.tone].word)}</span>
              <span className="mt-1 block">{t(hs.key, hs.vars)}</span>
            </div>
            <details className="border-t border-line px-4 sm:px-5">
              <summary className={summaryCls}>{t("Show the checks")}</summary>
              <dl className="divide-y divide-line">
                {health.map((h) => (
                  <div key={h.name} className="py-2">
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
            </details>
          </section>
        </div>
      )}

      {!r ? (
        <div role="alert" className="rounded-lg border border-red-300 bg-red-50 p-4">
          <p className="font-semibold text-red-800">{t("The records report could not load. Try again in a minute.")}</p>
          <Link href="/" className="btn-secondary mt-3">{t("Try again")}</Link>
        </div>
      ) : (
        <RecordsReport params={params} report={r} lang={lang as Lang} t={t} />
      )}
    </div>
  );
}
