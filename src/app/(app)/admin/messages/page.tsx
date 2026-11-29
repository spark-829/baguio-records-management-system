import { redirect } from "next/navigation";
import { PeopleTabs } from "@/components/section-tabs";
import { getT, pageTitle } from "@/lib/i18n/server";
import { getProfile } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { fmtDateTime } from "@/lib/labels";
import { CONTACT_TOPICS } from "@/lib/contact-admin";
import { markMessageHandled } from "./actions";

export const generateMetadata = pageTitle("Messages to the administrator");

type Msg = {
  id: number;
  created_at: string;
  user_id: string | null;
  name: string | null;
  reply_to: string | null;
  topic: string;
  message: string;
  page: string | null;
  ip: string | null;
  handled_at: string | null;
};

const COLS = "id, created_at, user_id, name, reply_to, topic, message, page, ip, handled_at";

export default async function MessagesPage() {
  const { t, lang } = await getT();
  const me = await getProfile();
  if (me.role !== "admin") redirect("/");
  const supabase = await createClient();
  const [open, done] = await Promise.all([
    supabase.from("rms_admin_messages").select(COLS).is("handled_at", null).order("created_at", { ascending: false }).limit(50),
    supabase.from("rms_admin_messages").select(COLS).not("handled_at", "is", null).order("handled_at", { ascending: false }).limit(20),
  ]);
  // Before the migration runs the table is missing: show an empty list.
  if (open.error || done.error) console.error("rms_admin_messages read failed:", (open.error ?? done.error)?.message);
  const openRows = (open.error ? [] : open.data ?? []) as Msg[];
  const doneRows = (done.error ? [] : done.data ?? []) as Msg[];

  const ids = [...new Set([...openRows, ...doneRows].map((m) => m.user_id).filter((x): x is string => Boolean(x)))];
  const people = new Map<string, { full_name: string; office_id: string | null }>();
  const offices = new Map<string, string>();
  if (ids.length > 0) {
    const [{ data: profiles }, { data: offs }] = await Promise.all([
      supabase.from("rms_profiles").select("id, full_name, office_id").in("id", ids),
      supabase.from("rms_offices").select("id, name"),
    ]);
    for (const p of profiles ?? []) people.set(p.id, { full_name: p.full_name, office_id: p.office_id });
    for (const o of offs ?? []) offices.set(o.id, o.name);
  }
  const topicLabel = (k: string) => t(CONTACT_TOPICS.find((x) => x.key === k)?.label ?? "Something else");
  const sender = (m: Msg) => {
    if (m.user_id) {
      const p = people.get(m.user_id);
      const office = p?.office_id ? offices.get(p.office_id) : null;
      return p ? (office ? `${p.full_name} · ${office}` : p.full_name) : t("Unknown person");
    }
    return `${m.name ?? ""} · ${t("not signed in")}`;
  };

  return (
    <div className="max-w-3xl space-y-4">
      <PeopleTabs current="messages" t={t} />
      <div>
        <h1 className="text-2xl font-bold">{t("Messages to the administrator")}</h1>
        <p className="mt-1 text-slate-600">{t("Sent from the sign-in page and the Help page. Answer the person, then mark the message handled.")}</p>
      </div>

      {openRows.length === 0 ? (
        <p className="card p-4">{t("No new messages.")}</p>
      ) : (
        <ul className="space-y-3">
          {openRows.map((m) => (
            <li key={m.id} className="card p-4">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="rounded bg-slate-100 px-2 py-0.5 text-sm font-semibold text-slate-800">{topicLabel(m.topic)}</span>
                <span className="font-semibold">{sender(m)}</span>
              </div>
              {m.reply_to && <p className="mt-1 font-mono text-sm break-all">{m.reply_to}</p>}
              <p className="text-sm text-slate-700">
                {fmtDateTime(m.created_at, lang)}
                {m.page ? ` · ${t("from {page}", { page: m.page })}` : ""}
              </p>
              <p className="mt-2 break-words whitespace-pre-wrap">{m.message}</p>
              <form action={markMessageHandled} className="mt-3">
                <input type="hidden" name="id" value={m.id} />
                <button className="btn-secondary min-h-11">{t("Mark handled")}</button>
              </form>
            </li>
          ))}
        </ul>
      )}

      {doneRows.length > 0 && (
        <details className="card p-4">
          <summary className="min-h-11 cursor-pointer font-semibold">{t("Handled recently ({n})", { n: doneRows.length })}</summary>
          <ul className="mt-2 divide-y divide-slate-200">
            {doneRows.map((m) => (
              <li key={m.id} className="py-2">
                <p className="text-sm text-slate-700">
                  {topicLabel(m.topic)} · {sender(m)} · {fmtDateTime(m.created_at, lang)}
                </p>
                <p className="break-words whitespace-pre-wrap">{m.message}</p>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
