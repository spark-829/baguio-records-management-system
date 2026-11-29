import { getProfile, isAuditOnly } from "@/lib/session";
import { getT } from "@/lib/i18n/server";
import { showsBell } from "@/lib/account-prefs";
import { AccountNav } from "./account-nav";

export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const [me, { t }] = await Promise.all([getProfile(), getT()]);
  const items = [
    { href: "/account", label: t("My settings") },
    { href: "/account/display", label: t("Display") },
    { href: "/account/start", label: t("Start page and lists") },
    ...(showsBell(me) ? [{ href: "/account/alerts", label: t("Alerts") }] : []),
    ...(!isAuditOnly(me) ? [{ href: "/account/assistant", label: t("Assistant") }] : []),
    { href: "/account/date-time", label: t("Date and time") },
    { href: "/account/security", label: t("Password and security") },
    { href: "/account/activity", label: t("My recent activity") },
    { href: "/account/help", label: t("Help") },
  ];
  return (
    <div className="lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-8">
      <AccountNav items={items} />
      <div className="min-w-0">{children}</div>
    </div>
  );
}
