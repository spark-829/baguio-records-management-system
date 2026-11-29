import Link from "next/link";
import { getProfile } from "@/lib/session";
import { getT, pageTitle } from "@/lib/i18n/server";
import { getPrefs } from "@/lib/prefs-server";
import { createClient } from "@/lib/supabase/server";
import { listSize } from "@/lib/list-size";
import { dateOpts } from "@/lib/account-prefs";
import { activityDetail, activityText, groupByDay, parseActivity } from "@/lib/account-activity";
import { fmtDate, fmtTime } from "@/lib/labels";
import { SectionTop } from "../section-top";

export const generateMetadata = pageTitle("My recent activity");

export default async function ActivityPage({ searchParams }: { searchParams: Promise<{ n?: string }> }) {
  const [{ t, lang }, me, sp] = await Promise.all([getT(), getProfile(), searchParams]);
  const df = dateOpts(await getPrefs(me.id));
  const n = listSize(sp.n, 50, 200);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("rms_my_activity", { p_limit: Math.min(n + 1, 200), p_days: 30 });
  const all = parseActivity(data);
  const more = all.length > n;
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date());
  const groups = groupByDay(all.slice(0, n), today);
  const [before, after] = t("See something you did not do? {link} and tell your administrator.").split("{link}");
  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <SectionTop title={t("My recent activity")} intro={t("Your sign-ins and what you did in the last 30 days. Only you and the auditors can see this.")} />
      </div>
      {error ? (
        <p role="alert" className="text-red-800">{t("Could not load your activity. Try again in a minute.")}</p>
      ) : groups.length === 0 ? (
        <p className="text-slate-700">{t("No activity in the last 30 days.")}</p>
      ) : (
        groups.map((g) => (
          <section key={g.day}>
            <h2 className="text-lg font-semibold">{g.when === "today" ? t("Today") : g.when === "yesterday" ? t("Yesterday") : fmtDate(g.day, lang, df)}</h2>
            <ul className="mt-2 divide-y divide-line border-y border-line">
              {g.rows.map((r, i) => {
                const a = activityText(r);
                const detail = activityDetail(r);
                return (
                  <li key={`${r.at}-${i}`} className="py-2">
                    <span className="tabular-nums">{fmtTime(r.at, lang, df)}</span> {t(a.key, a.vars)}
                    {detail && <span className="block text-sm text-slate-700">{detail}</span>}
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      )}
      {more && n < 200 && (
        <Link prefetch={false} href={`?n=${n + 50}`} className="btn-secondary no-underline">{t("Show {n} more", { n: 50 })}</Link>
      )}
      <p className="text-slate-700">
        {before}
        <Link prefetch={false} href="/account/security">{t("Change your password")}</Link>
        {after}
      </p>
    </div>
  );
}
