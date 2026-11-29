import { redirect } from "next/navigation";
import { getProfile } from "@/lib/session";
import { getT, pageTitle } from "@/lib/i18n/server";
import { getPrefs } from "@/lib/prefs-server";
import { DUE_DAYS, showsBell } from "@/lib/account-prefs";
import { SectionTop } from "../section-top";
import { SaveButton } from "../save-button";
import { saveAlerts } from "../actions";

export const generateMetadata = pageTitle("Alerts");

export default async function AlertsPage({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const [{ t }, me, sp] = await Promise.all([getT(), getProfile(), searchParams]);
  if (!showsBell(me)) redirect("/account");
  const prefs = await getPrefs(me.id);
  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <SectionTop title={t("Alerts")} saved={sp.saved ? t("Your alert settings are saved.") : null} error={Boolean(sp.error)} />
      </div>
      <form action={saveAlerts} className="space-y-6">
        <fieldset>
          <legend className="font-semibold">{t("Show in the bell")}</legend>
          <label className="flex min-h-11 items-center gap-3">
            <input type="checkbox" name="receive" defaultChecked={prefs.alertKinds.receive} className="checkbox" />
            {t("Sent to my office, not yet received")}
          </label>
          <label className="flex min-h-11 items-center gap-3">
            <input type="checkbox" name="due" defaultChecked={prefs.alertKinds.due} className="checkbox" />
            {t("Due soon")}
          </label>
          <p className="mt-2 flex items-start gap-2 text-slate-700">
            <svg aria-hidden="true" viewBox="0 0 20 20" className="mt-1 h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M4 10l4 4 8-8" /></svg>
            {t("Late records are always shown, because they are past the Citizen's Charter time limit.")}
          </p>
        </fieldset>
        <div>
          <label htmlFor="alert-days" className="font-semibold">{t("Count a record as due soon when it is due within")}</label>
          <select id="alert-days" name="days" defaultValue={String(prefs.dueDays)} className="input mt-1 max-w-xs" aria-describedby="alert-days-hint">
            {DUE_DAYS.map((n) => <option key={n} value={n}>{t("{n} days", { n })}</option>)}
          </select>
          <p id="alert-days-hint" className="mt-1 text-sm text-slate-700">{t("Today counts. This also changes the Due soon tags on your dashboard.")}</p>
        </div>
        <SaveButton label={t("Save alert settings")} />
      </form>
    </div>
  );
}
