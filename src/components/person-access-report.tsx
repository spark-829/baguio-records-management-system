import Form from "next/form";
import Link from "next/link";
import { getT } from "@/lib/i18n/server";
import { fmtDateTime } from "@/lib/labels";
import { ACCESS_EVENT_LABEL } from "@/lib/access-events";

export type PersonAccessRow = { tracking_no: string; subject: string; record_id: string; event: string; accessed_by: string; ip: string | null; accessed_at: string };

/** "Who accessed this person's records?" (Data Privacy Act requests). Rows come from rms_person_access_report. Used on /admin/access and /reports/person-access. */
export async function PersonAccessReport({ action, person, rows, error, heading = true }: { action: string; person?: string; rows: PersonAccessRow[] | null; error?: string | null; heading?: boolean }) {
  const { t, lang } = await getT();
  return (
    <section className="card space-y-3 p-4">
      {heading && (
        <div>
          <h2 className="font-semibold">{t("Who accessed this person's records?")}</h2>
          <p className="text-sm text-slate-600">
            {t("For Data Privacy Act requests. Lists every time a record naming this person as sender or recipient was opened or downloaded.")}
          </p>
        </div>
      )}
      <Form action={action} prefetch={false} className="flex flex-wrap gap-2">
        <label htmlFor="acc-person" className="sr-only">{t("Person's name")}</label>
        <input id="acc-person" name="person" defaultValue={person ?? ""} className="input w-72" placeholder={t("e.g. Juan dela Cruz")} minLength={3} required />
        <button className="btn-secondary">{t("Run report")}</button>
      </Form>
      {error && <p className="text-sm text-red-700">{error}</p>}
      {rows && (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-sm font-semibold text-slate-600">
              <tr><th className="px-3 py-2">{t("When")}</th><th className="px-3 py-2">{t("Who")}</th><th className="px-3 py-2">{t("What")}</th><th className="px-3 py-2">{t("Record")}</th><th className="px-3 py-2">{t("IP")}</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r, i) => (
                <tr key={i}>
                  <td className="whitespace-nowrap px-3 py-2 text-slate-600">{fmtDateTime(r.accessed_at, lang)}</td>
                  <td className="px-3 py-2">{r.accessed_by}</td>
                  <td className="px-3 py-2">{t(ACCESS_EVENT_LABEL[r.event] ?? r.event)}</td>
                  <td className="px-3 py-2">{r.subject === "(confidential)" ? <span className="font-mono whitespace-nowrap">{r.tracking_no}</span> : <Link className="tap-link font-mono whitespace-nowrap text-brand-700 hover:underline" href={`/records/${r.record_id}`}>{r.tracking_no}</Link>} <span className="text-slate-600">{r.subject === "(confidential)" ? t("Confidential record") : r.subject}</span></td>
                  <td className="px-3 py-2 font-mono text-xs">{r.ip || "—"}</td>
                </tr>
              ))}
              {rows.length === 0 && <tr><td colSpan={5} className="px-3 py-4 text-center text-slate-500">{t("No access found for records naming “{name}”.", { name: person ?? "" })}</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
