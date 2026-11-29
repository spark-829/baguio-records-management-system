import { getProfile, isAuditOnly } from "@/lib/session";
import { getT, pageTitle } from "@/lib/i18n/server";
import { getPrefs } from "@/lib/prefs-server";
import { landingOptions, ROWS, SORTS } from "@/lib/account-prefs";
import { SectionTop } from "../section-top";
import { SaveButton } from "../save-button";
import { saveStart } from "../actions";

export const generateMetadata = pageTitle("Start page and lists");

const SORT_LABEL = { newest: "Newest first", due: "Due date, soonest first", updated: "Recently updated first" } as const;
const OPT = "flex min-h-11 items-center gap-3";

export default async function StartPage({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const [{ t }, me, sp] = await Promise.all([getT(), getProfile(), searchParams]);
  const prefs = await getPrefs(me.id);
  const opts = landingOptions(me);
  const landing = (opts.find((o) => o.key === prefs.landing) ?? opts[0]).key;
  const auditOnly = isAuditOnly(me);
  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <SectionTop title={t("Start page and lists")} saved={sp.saved ? t("Your start page and list settings are saved.") : null} error={Boolean(sp.error)} />
      </div>
      <form action={saveStart} className="space-y-6">
        <fieldset>
          <legend className="font-semibold">{t("Page to open after you sign in")}</legend>
          <p className="text-sm text-slate-700">{t("The Dashboard link still works as usual.")}</p>
          {opts.map((o) => (
            <label key={o.key} className={OPT}>
              <input type="radio" name="landing" value={o.key} defaultChecked={o.key === landing} className="checkbox" />
              {t(o.label)}
            </label>
          ))}
        </fieldset>
        {!auditOnly && (
          <>
            <fieldset>
              <legend className="font-semibold">{t("Rows per page in record lists")}</legend>
              {ROWS.map((n) => (
                <label key={n} className={OPT}>
                  <input type="radio" name="rows" value={n} defaultChecked={n === prefs.rows} className="checkbox" />
                  {n}
                </label>
              ))}
            </fieldset>
            <fieldset>
              <legend className="font-semibold">{t("Order of record lists")}</legend>
              {SORTS.map((k) => (
                <label key={k} className={OPT}>
                  <input type="radio" name="sort" value={k} defaultChecked={k === prefs.sort} className="checkbox" />
                  {t(SORT_LABEL[k])}
                </label>
              ))}
            </fieldset>
          </>
        )}
        <SaveButton label={t("Save start page and lists")} />
      </form>
    </div>
  );
}
