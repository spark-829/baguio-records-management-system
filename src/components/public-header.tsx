import { getT } from "@/lib/i18n/server";
import { BrandLockup } from "@/components/brand";
import { LangToggle } from "@/components/lang-toggle";
import { CodeIcon } from "@/components/icons";

/**
 * Header for pages people see before signing in (sign-in, tracking, survey, terms, privacy), in the same city style as the
 * signed-in header (after baguio.gov.ph): a tall branding band with the logo and language, then a dark teal menu band with
 * the two public pages, then the mint edge. About the developer shows on the sign-in page only.
 */
export async function PublicHeader({
  width = "max-w-7xl",
  developer = false,
  current,
}: {
  width?: string;
  developer?: boolean;
  current?: "/login" | "/track";
}) {
  const { t } = await getT();
  const links = [
    { href: "/login", label: t("Staff sign-in") },
    { href: "/track", label: t("Track your document") },
  ];
  return (
    <header className="on-dark border-b-4 border-gold-500 bg-brand-700 text-white">
      <div className={`mx-auto flex ${width} flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:min-h-20 sm:py-2`}>
        <BrandLockup />
        <div className="ml-auto flex items-center gap-2">
          {developer && <DeveloperLink label={t("About the developer")} short={t("Developer")} />}
          <LangToggle dark />
        </div>
      </div>
      <div className="border-t border-white/15 bg-brand-800">
        <nav aria-label={t("Public pages")} className={`mx-auto flex ${width} items-stretch overflow-x-auto px-1 sm:px-4`}>
          {links.map((l) => (
            <a key={l.href} href={l.href} aria-current={current === l.href ? "page" : undefined} className={`nav-band-link ${current === l.href ? "font-bold" : "font-semibold"}`}>
              {l.label}
            </a>
          ))}
        </nav>
      </div>
    </header>
  );
}

/** Small header link to /developer: icon only on phones, icon and word from sm up. */
function DeveloperLink({ label, short }: { label: string; short: string }) {
  return (
    <a
      href="/developer"
      title={label}
      aria-label={label}
      className="inline-flex h-11 min-w-11 items-center justify-center gap-2 rounded-lg border-2 border-white/60 px-2.5 font-semibold text-white no-underline hover:bg-white/10"
    >
      <CodeIcon className="h-5 w-5" />
      <span aria-hidden="true" className="hidden sm:inline">{short}</span>
    </a>
  );
}
