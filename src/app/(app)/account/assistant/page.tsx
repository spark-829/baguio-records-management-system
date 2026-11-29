import { redirect } from "next/navigation";
import { getProfile, isAuditOnly } from "@/lib/session";
import { getT, pageTitle } from "@/lib/i18n/server";
import { getPrefs } from "@/lib/prefs-server";
import { SectionTop } from "../section-top";
import { SaveButton } from "../save-button";
import { saveAssistant } from "../actions";
import { ClearChat } from "./clear-chat";

export const generateMetadata = pageTitle("Assistant");

export default async function AssistantSettingsPage({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const [{ t }, me, sp] = await Promise.all([getT(), getProfile(), searchParams]);
  if (isAuditOnly(me)) redirect("/account");
  const prefs = await getPrefs(me.id);
  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <SectionTop title={t("Assistant")} saved={sp.saved ? t("Your assistant settings are saved.") : null} error={Boolean(sp.error)} />
      </div>
      <form action={saveAssistant} className="space-y-4">
        <div>
          <label className="flex min-h-11 items-center gap-3 font-semibold">
            <input type="checkbox" name="assistant" defaultChecked={prefs.assistant} className="checkbox" aria-describedby="assistant-hint" />
            {t("Show the Ask the assistant button")}
          </label>
          <p id="assistant-hint" className="text-sm text-slate-700">{t("If you hide it, open the assistant from the My account menu.")}</p>
        </div>
        <SaveButton label={t("Save assistant settings")} />
      </form>
      <section className="space-y-2">
        <h2 className="text-lg font-semibold">{t("Chat history")}</h2>
        <p className="text-slate-700">{t("Your chat is kept only in this browser tab and is deleted when you sign out. It is never saved on the server.")}</p>
        <ClearChat userId={me.id} />
      </section>
    </div>
  );
}
