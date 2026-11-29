import Link from "next/link";
import { getT } from "@/lib/i18n/server";

/** Back link (phones), saved or error banner, h1 and intro for a My settings page. */
export async function SectionTop({ title, intro, saved, error }: { title: string; intro?: string; saved?: string | null; error?: boolean }) {
  const { t } = await getT();
  return (
    <>
      <Link prefetch={false} href="/account" className="mb-3 inline-flex min-h-11 items-center lg:hidden">
        {t("Back to My settings")}
      </Link>
      {saved && (
        <p role="status" className="mb-4 rounded-md border-2 border-emerald-700 bg-emerald-50 px-4 py-3 font-semibold text-emerald-900">
          {saved}
        </p>
      )}
      {error && (
        <p role="alert" className="mb-4 rounded-md border-2 border-red-700 bg-red-50 px-4 py-3 font-semibold text-red-900">
          {t("Could not save. Check your connection and try again.")}
        </p>
      )}
      <h1 className="text-2xl font-bold">{title}</h1>
      {intro && <p className="mt-2 text-slate-700">{intro}</p>}
    </>
  );
}
