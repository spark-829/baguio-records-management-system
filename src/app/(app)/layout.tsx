import Link from "next/link";
import { SigninNote } from "@/components/signin-note";
import { canAudit, getProfile, getSettings, isAuditOnly } from "@/lib/session";
import { IdleLogout } from "@/components/idle-logout";
import { AssistantLauncher } from "@/components/assistant-launcher";
import { ROLE_LABEL } from "@/lib/labels";
import { signOut } from "../login/actions";
import { HeaderScrollState, NavLinks } from "@/components/nav-links";
import { BrandLockup, SiteFooter } from "@/components/brand";
import { AccountMenu } from "@/components/account-menu";
import { LogOutIcon } from "@/components/icons";
import { inlineNav } from "@/lib/nav";
import { getT } from "@/lib/i18n/server";
import { AlertBell } from "@/components/alert-bell";
import { assistantContext } from "@/lib/chat-prompts";
import { isAiDemo } from "@/lib/ai-demo";
import { isHrmoCss } from "@/lib/office-features";
import { hasCalendar } from "@/lib/role-scope";
import { getDisplay, getPrefs } from "@/lib/prefs-server";
import { PrefsProvider } from "@/lib/prefs-client";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const [me, settings, { t }, display] = await Promise.all([getProfile(), getSettings(), getT(), getDisplay()]);
  const prefs = await getPrefs(me.id);
  const auditOnly = isAuditOnly(me);
  const links = auditOnly
    ? [
        // An auditor with no office (e.g. COA): the audit trail is their whole job, records stay with the offices.
        { href: "/admin/audit", label: t("Audit log") },
        { href: "/admin/access", label: t("Access history") },
      ]
    : me.role === "admin"
    ? [
        { href: "/", label: t("Security") },
        { href: "/admin/users", label: t("Users") },
        { href: "/admin/messages", label: t("Messages") },
        { href: "/admin/offices", label: t("Offices") },
        { href: "/admin/access", label: t("Access history") },
        { href: "/admin/audit", label: t("Audit log") },
        { href: "/admin/analytics", label: t("Analytics") },
        { href: "/records", label: t("Records") },
        { href: "/admin/bin", label: t("Bin") },
        { href: "/admin/settings", label: t("Settings") },
      ]
    : [
        { href: "/", label: t("Dashboard") },
        { href: "/records", label: t("Records") },
        ...(me.role !== "viewer" ? [{ href: "/records/new", label: t("Register") }] : []),
        ...(canAudit(me) ? [{ href: "/admin/access", label: t("Access history") }, { href: "/admin/audit", label: t("Audit log") }] : []),
        ...(me.role === "records_officer" ? [{ href: "/boxes", label: t("Boxes") }] : []),
        ...(hasCalendar(me) ? [{ href: "/calendar", label: t("Calendar") }] : []),
        ...(me.role !== "staff" ? [{ href: "/reports", label: t("Reports") }] : []),
        ...(me.role === "staff" && isHrmoCss({ role: me.role, officeCode: me.office?.code, windowFlag: me.window_intake })
          ? [{ href: "/reports/satisfaction", label: t("Client satisfaction") }]
          : []),
      ];
  const inline = inlineNav(links.length);
  const ctx = assistantContext(me);
  const roleLabel = ROLE_LABEL[me.role];
  const showRole = !me.full_name.includes(roleLabel);
  const line2 = [showRole ? t(roleLabel) : null, me.office?.name ?? null].filter(Boolean).join(" · ");
  return (
    <PrefsProvider date={prefs.dateFmt} time={prefs.timeFmt}>
    <div className="app-shell flex min-h-screen flex-col">
      <a href="#main" className="sr-only z-50 rounded-lg bg-white px-4 py-3 font-semibold text-brand-800 focus:not-sr-only focus:fixed focus:top-2 focus:left-2">
        {t("Skip to main content")}
      </a>
      {/* Header after baguio.gov.ph: one tall teal bar (88px from sm up) with the logo and two name lines split by a white rule,
          white links with a sliding underline, and a soft shadow once the page scrolls (HeaderScrollState). */}
      <header className="shell-header no-print on-dark sticky top-0 z-30 bg-brand-700 text-white">
        <div className="shell-bar mx-auto flex max-w-7xl items-center gap-x-2 px-4 py-2 sm:gap-x-4 xl:gap-x-8">
          <Link prefetch={false} href="/" className="flex min-h-11 min-w-0 items-center rounded-lg xl:shrink-0">
            <BrandLockup />
          </Link>
          <NavLinks part="inline" links={links} inline={inline} />
          <div className="ml-auto flex shrink-0 items-center gap-2">
            {me.office_id && me.role !== "admin" && <AlertBell officeCode={me.office?.code ?? null} />}
            <AccountMenu name={me.full_name} detail={line2} text={display.text} contrast={display.contrast} askAssistant={!auditOnly && !prefs.assistant} />
            <form action={signOut} className="hidden sm:block">
              <button
                aria-label={t("Sign out")}
                title={t("Sign out")}
                className="inline-flex h-11 w-11 items-center justify-center rounded-lg border-2 border-white/60 text-white hover:bg-white/10"
              >
                <LogOutIcon />
              </button>
            </form>
          </div>
          <NavLinks
            part="menu"
            links={links}
            inline={inline}
            signOutSlot={
              <form action={signOut}>
                <button className="flex min-h-12 w-full items-center gap-3 rounded-lg px-3 text-left font-medium text-white hover:bg-white/10">
                  <LogOutIcon className="h-5 w-5" />
                  {t("Sign out")}
                </button>
              </form>
            }
          />
        </div>
        <div className="shell-who-strip border-t border-white/20 px-4 py-1.5 text-sm" title={line2 ? `${me.full_name} · ${line2}` : me.full_name}>
          <div className="mx-auto max-w-7xl leading-snug [overflow-wrap:anywhere]">
            <span className="font-semibold">{me.full_name}</span>
            {line2 && <span className="text-brand-100"> · {line2}</span>}
          </div>
        </div>
      </header>
      <HeaderScrollState />
      <main id="main" className="mx-auto w-full max-w-7xl flex-1 px-4 pt-6 pb-20 sm:pt-8"><SigninNote />{children}</main>
      <SiteFooter className="mt-12 pb-24" help />
      {!auditOnly && <AssistantLauncher showButton={prefs.assistant} userId={me.id} greeting={ctx.greeting} scope={ctx.scope} office={ctx.office} prompts={ctx.prompts} demo={isAiDemo()} />}
      <IdleLogout minutes={settings.idleTimeoutMinutes} />
    </div>
    </PrefsProvider>
  );
}
