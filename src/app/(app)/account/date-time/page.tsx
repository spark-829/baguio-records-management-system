import { getProfile } from "@/lib/session";
import { getT, pageTitle } from "@/lib/i18n/server";
import { getPrefs } from "@/lib/prefs-server";
import { DATE_FMTS, TIME_FMTS } from "@/lib/account-prefs";
import { fmtDate, fmtTime } from "@/lib/labels";
import { SectionTop } from "../section-top";
import { SaveButton } from "../save-button";
import { saveDateTime } from "../actions";

export const generateMetadata = pageTitle("Date and time");

const OPT = "flex min-h-11 items-center gap-3";

export default async function DateTimePage({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const [{ t, lang }, me, sp] = await Promise.all([getT(), getProfile(), searchParams]);
  const prefs = await getPrefs(me.id);
  const now = new Date().toISOString();
  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <SectionTop title={t("Date and time")} saved={sp.saved ? t("Your date and time format is saved.") : null} error={Boolean(sp.error)} />
      </div>
      <form action={saveDateTime} className="space-y-6">
        <fieldset>
          <legend className="font-semibold">{t("Date")}</legend>
          {DATE_FMTS.map((x) => (
            <label key={x} className={OPT}>
              <input type="radio" name="date" value={x} defaultChecked={x === prefs.dateFmt} className="checkbox" />
              {fmtDate(now, lang, { date: x })}
            </label>
          ))}
        </fieldset>
        <fieldset>
          <legend className="font-semibold">{t("Time")}</legend>
          {TIME_FMTS.map((x) => (
            <label key={x} className={OPT}>
              <input type="radio" name="time" value={x} defaultChecked={x === prefs.timeFmt} className="checkbox" />
              {`${fmtTime(now, lang, { time: x })} (${t(x === "24" ? "24-hour" : "12-hour")})`}
            </label>
          ))}
        </fieldset>
        <p className="text-slate-700">{t("All times are Philippine time (Asia/Manila, UTC+8), whatever the clock on your computer says. Printed slips, receipts and CSV files keep their standard format.")}</p>
        <SaveButton label={t("Save date and time")} />
      </form>
    </div>
  );
}
