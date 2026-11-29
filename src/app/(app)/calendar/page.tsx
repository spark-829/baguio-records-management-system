import { redirect } from "next/navigation";
import { DueCalendar, type DueItem } from "@/components/due-calendar";
import { getT, pageTitle } from "@/lib/i18n/server";
import { getProfile } from "@/lib/session";
import { hasCalendar } from "@/lib/role-scope";
import { createClient } from "@/lib/supabase/server";
import { getPrefs } from "@/lib/prefs-server";

export const generateMetadata = pageTitle("Calendar");

const DONE = "(completed,released,archived)";
// Kept small for the Workers CPU limit: the latest late records and the next ones due, not every open record.
const LATE_CAP = 300;
const UPCOMING_CAP = 700;

/** Month calendar of due dates for the people who handle them. Only open records the account may see (RLS). */
export default async function CalendarPage() {
  const [{ t }, me] = await Promise.all([getT(), getProfile()]);
  if (!hasCalendar(me)) redirect("/");
  const prefs = await getPrefs(me.id);
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date());
  const supabase = await createClient();
  type Row = { id: string; tracking_no: string; subject: string; due_date: string; current_office: { name: string } | null };
  const COLS = "id, tracking_no, subject, due_date, current_office:rms_offices!rms_records_current_office_id_fkey(name)";
  const base = () => supabase.from("rms_records").select(COLS).is("deleted_at", null).not("status", "in", DONE).not("due_date", "is", null);
  const [late, upcoming, totals] = await Promise.all([
    base().lt("due_date", today).order("due_date", { ascending: false }).limit(LATE_CAP),
    base().gte("due_date", today).order("due_date", { ascending: true }).limit(UPCOMING_CAP),
    supabase.rpc("rms_dashboard_totals"),
  ]);
  const failed = late.error || upcoming.error;
  if (failed) console.error("calendar query failed", failed.message);
  const rows = [...((late.data ?? []) as unknown as Row[]), ...((upcoming.data ?? []) as unknown as Row[])];
  const items: DueItem[] = rows.map((r) => ({
    id: r.id,
    tracking_no: r.tracking_no,
    subject: r.subject,
    due_date: r.due_date.slice(0, 10),
    office: r.current_office?.name ?? null,
  }));
  const lateTotal = Number((totals.data as { overdue?: number } | null)?.overdue) || 0;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">{t("Calendar")}</h1>
        <p className="mt-1 max-w-prose text-slate-700">{t("Open records by due date. Tap a date to see what is due that day.")}</p>
      </div>
      {failed ? (
        <p role="alert" className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-red-800">
          {t("The calendar could not load. Try again in a minute.")}
        </p>
      ) : (
        <DueCalendar soonDays={prefs.dueDays} today={today} lateTotal={lateTotal} items={items} />
      )}
    </div>
  );
}
