import Link from "next/link";
import { getProfile, isAuditOnly } from "@/lib/session";
import { getT, pageTitle } from "@/lib/i18n/server";
import { getDisplay, getPrefs } from "@/lib/prefs-server";
import { dateOpts, landingOptions, showsBell } from "@/lib/account-prefs";
import { fmtDate, fmtDateTime, fmtTime } from "@/lib/labels";
import { deviceLabel, type SigninInfo } from "@/lib/signin-extras";
import { createClient } from "@/lib/supabase/server";
import { LANGS } from "@/lib/i18n/core";

export const generateMetadata = pageTitle("My settings");

const SORT_LABEL = { newest: "Newest first", due: "Due date, soonest first", updated: "Recently updated first" } as const;

export default async function AccountPage() {
  const [{ t, lang }, me, display] = await Promise.all([getT(), getProfile(), getDisplay()]);
  const prefs = await getPrefs(me.id);
  const df = dateOpts(prefs);
  const auditOnly = isAuditOnly(me);
  const supabase = await createClient();
  const { data: infoData } = await supabase.rpc("rms_my_signin_info");
  const info = infoData as SigninInfo | null;
  const now = new Date().toISOString();

  const opts = landingOptions(me);
  const landing = (opts.find((o) => o.key === prefs.landing) ?? opts[0]).label;
  const alertParts = [prefs.alertKinds.receive ? t("To receive") : null, t("late"), prefs.alertKinds.due ? t("due soon ({n} days)", { n: prefs.dueDays }) : null].filter(Boolean).join(", ");
  const alertText = alertParts.charAt(0).toUpperCase() + alertParts.slice(1);

  const rows: { key: string; section: string; href: string; value: string; link?: string }[] = [
    {
      key: "Display",
      section: "Display",
      href: "/account/display",
      value: [LANGS.find((l) => l.code === lang)?.label ?? lang, display.text === "large" ? t("Large text") : t("Normal text"), display.contrast === "high" ? t("High contrast") : t("Standard contrast")].join(" · "),
    },
    {
      key: "Start page and lists",
      section: "Start page and lists",
      href: "/account/start",
      value: [t(landing), ...(auditOnly ? [] : [t("{n} rows", { n: prefs.rows }), t(SORT_LABEL[prefs.sort])])].join(" · "),
    },
    ...(showsBell(me) ? [{ key: "Alerts", section: "Alerts", href: "/account/alerts", value: alertText }] : []),
    ...(!auditOnly ? [{ key: "Assistant", section: "Assistant", href: "/account/assistant", value: prefs.assistant ? t("Button shown") : t("Button hidden") }] : []),
    { key: "Date and time", section: "Date and time", href: "/account/date-time", value: `${fmtDate(now, lang, df)} · ${fmtTime(now, lang, df)}` },
    { key: "Password and security", section: "Password and security", href: "/account/security", value: t("Change password, two-step sign-in") },
    {
      key: "My recent activity",
      section: "My recent activity",
      href: "/account/activity",
      value: !info || info.first || !info.previous_at ? t("This is your first sign-in.") : t("Last sign-in: {date}, {device}", { date: fmtDateTime(info.previous_at, lang, df), device: deviceLabel(info.previous_ua) }),
    },
    { key: "Help", section: "Help", href: "/account/help", value: t("Common questions, how-to steps, message the administrator"), link: t("Open|help link") },
  ];

  return (
    <div className="max-w-3xl space-y-4">
      <h1 className="text-2xl font-bold">{t("My settings")}</h1>
      <dl className="divide-y divide-line border-y border-line">
        {rows.map((r) => (
          <div key={r.key} className="grid gap-x-4 gap-y-1 py-3 sm:grid-cols-[12rem_minmax(0,1fr)_auto] sm:items-center">
            <dt className="font-semibold">{t(r.key)}</dt>
            <dd className="text-slate-700 [overflow-wrap:anywhere]">{r.value}</dd>
            <dd>
              <Link prefetch={false} href={r.href} className="inline-flex min-h-11 items-center">
                {r.link ?? t("Change|settings link")}
                <span className="sr-only"> {t(r.section)}</span>
              </Link>
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
