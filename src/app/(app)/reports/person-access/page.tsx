import { redirect } from "next/navigation";
import { getT, pageTitle } from "@/lib/i18n/server";
import { getProfile } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { canRunPersonReport } from "@/lib/role-scope";
import { ReportsNav } from "@/components/reports-nav";
import { PersonAccessReport, type PersonAccessRow } from "@/components/person-access-report";

export const generateMetadata = pageTitle("Who viewed a person's records");

/** Data Privacy Officer (City Legal head): answers "who looked at my records?" requests. The database allows only admins, auditors and the DPO (rms_person_access_report). */
export default async function PersonAccessPage({ searchParams }: { searchParams: Promise<{ person?: string }> }) {
  const { t } = await getT();
  const me = await getProfile();
  if (!canRunPersonReport(me)) redirect("/reports");
  const { person } = await searchParams;
  const q = (person ?? "").slice(0, 100);
  const supabase = await createClient();
  const report = q ? await supabase.rpc("rms_person_access_report", { p_person: q }) : null;
  return (
    <div className="space-y-5">
      <ReportsNav me={me} current="/reports/person-access" />
      <div>
        <h1 className="text-2xl font-bold">{t("Who viewed a person's records")}</h1>
        <p className="max-w-3xl text-slate-700">
          {t("For Data Privacy Act requests. Type the name of the person who asked. The list shows every time a record naming them as sender or recipient was opened or downloaded, and by whom.")}
        </p>
      </div>
      <PersonAccessReport action="/reports/person-access" person={q} rows={(report?.data as PersonAccessRow[] | null | undefined) ?? null} error={report?.error?.message} heading={false} />
    </div>
  );
}
