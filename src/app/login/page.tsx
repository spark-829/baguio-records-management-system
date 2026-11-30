import { getT, pageTitle } from "@/lib/i18n/server";
import { safeNextPath } from "@/lib/safe-next";
import { LoginForm } from "./login-form";
import { SiteFooter } from "@/components/brand";
import { PublicHeader } from "@/components/public-header";
import { DEMO_START, demoEmailParam, demoHref } from "@/lib/demo-accounts";
import { AllAccounts } from "./all-accounts";
import { TryAs } from "./try-as";
import { StatusLine } from "@/components/status-line";
import { HelpCenter } from "@/components/help-center";
import { ContactAdmin } from "@/components/contact-admin";
import { buildFaqGroups, faqFor } from "@/lib/help-faq";


const NOTICES: Record<string, string> = {
  "no-access": "This account has no active RMS profile. Ask an administrator for access.",
  locked: "This account is locked. Try again later or ask an administrator to unlock it.",
  idle: "You were signed out because the computer was not used for a while. This keeps records safe. Please sign in again.",
  "signed-out": "You have signed out safely.",
  expired: "Your sign-in has ended. Please sign in again.",
};

export const generateMetadata = pageTitle("Sign in");

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string; next?: string; email?: string }> }) {
  const { t } = await getT();
  const { error, next, email } = await searchParams;
  const nextPath = safeNextPath(next) ?? "";
  const prefill = demoEmailParam(email);
  const demo = process.env.RMS_PRODUCTION !== "1";
  return (
    <div className="flex min-h-screen flex-col">
      <a href="#main" className="sr-only z-50 rounded-lg bg-white px-4 py-3 font-semibold text-brand-800 focus:not-sr-only focus:fixed focus:top-2 focus:left-2">
        {t("Skip to main content")}
      </a>
      <PublicHeader developer />
      <main id="main" className="flex-1 bg-page px-4 py-8 sm:py-12">
        {/* No useless whitespace (docs/design/principles.md): on wide screens the intro sits above both
            columns so the two columns end at about the same height; with no demo list there is one column. */}
        <div className={`mx-auto mb-6 w-full ${demo ? "max-w-5xl" : "max-w-xl"}`}>
          <StatusLine />
          <p className={`mt-4 text-lg text-slate-700 ${demo ? "hidden md:block" : ""}`}>{t("Register incoming and outgoing documents, route them between offices, see where each one is, and find it again in seconds.")}</p>
        </div>
        <div className={`mx-auto grid w-full items-start gap-8 ${demo ? "max-w-5xl md:grid-cols-2" : "max-w-xl"}`}>
          <div className="space-y-8">
          <div className="card p-6 sm:p-8">
            <h1 className="text-2xl font-bold">{t("Sign in")}</h1>
            {error && NOTICES[error] && (
              <p role="status" className={`mt-3 rounded-lg border p-3 text-sm ${error === "signed-out" ? "border-emerald-300 bg-emerald-50 text-emerald-900" : "border-amber-300 bg-amber-50 text-amber-900"}`}>{t(NOTICES[error])}</p>
            )}
            <LoginForm next={nextPath} email={prefill} />
          </div>
          <section id="help" aria-labelledby="help-h" className="card scroll-mt-4 border-brand-600 bg-brand-50 p-5">
            <h2 id="help-h" className="text-lg font-bold">{t("Help and common questions")}</h2>
            <p className="mt-1">{t("Search the questions below, or send a message to the administrator.")}</p>
            <p className="mt-2 flex flex-wrap gap-x-5">
              <a href="/login/forgot" className="tap-link font-semibold text-brand-700 underline">{t("Ask for password help")}</a>
              <a href="/track" className="tap-link font-semibold text-brand-700 underline">{t("Track your document")}</a>
            </p>
            <HelpCenter groups={buildFaqGroups(faqFor({ signedIn: false }), t)} contactHref="#contact-admin" folded />
            <div className="mt-4 border-t border-brand-200 pt-4"><ContactAdmin signedIn={false} page="/login" collapsible /></div>
            <p className="mt-3 flex flex-wrap gap-x-5">
              <a href="/terms" className="tap-link font-semibold text-brand-700 underline">{t("Terms of use")}</a>
              <a href="/privacy" className="tap-link font-semibold text-brand-700 underline">{t("Privacy notice")}</a>
            </p>
          </section>
          </div>
          <div>
            {demo && <p className="mb-6 text-lg text-slate-700 md:hidden">{t("Register incoming and outgoing documents, route them between offices, see where each one is, and find it again in seconds.")}</p>}
            {/* The demo account list is for this portfolio demo only; RMS_PRODUCTION=1 hides it (QA-102). */}
            {demo && (
            <section className="card p-5" aria-labelledby="demo-accounts">
              <h2 id="demo-accounts" className="text-lg font-bold">{t("Demo accounts (password: Demo@2026)")}</h2>
              <div className="mt-4"><TryAs /></div>
              <h3 className="mt-5 font-semibold text-ink">{t("Good places to start")}</h3>
              <p className="text-sm text-slate-600">{t("Choose an email to fill in the sign-in form.")}</p>
              <ul className="mt-2 divide-y divide-slate-200 border-y border-slate-200">
                {DEMO_START.map((d) => (
                  <li key={d.email} className="py-2.5">
                    <a href={demoHref(d.email, nextPath)} className="font-mono text-sm break-words text-brand-700 underline underline-offset-2">{d.email}</a>
                    <p className="text-sm text-slate-600">{t(d.role)}</p>
                  </li>
                ))}
              </ul>
              <AllAccounts next={nextPath} />
            </section>
            )}
            <p className={`text-sm text-slate-600 ${demo ? "mt-4" : ""}`}>
              {t("Portfolio demo built by")}{" "}
              <a href="/developer" className="font-semibold text-brand-700 underline">Vicson Yaris</a>.{" "}
              {t("Not an official City Government system; all data is fictional.")}
            </p>
          </div>
        </div>
      </main>
      <SiteFooter className="" />
    </div>
  );
}
