import Link from "next/link";
import { getProfile, getSettings } from "@/lib/session";
import { getT, pageTitle } from "@/lib/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { isDemoAccount } from "@/lib/demo-accounts";
import { SectionTop } from "../section-top";
import { signOutOthers } from "../actions";
import { PasswordForm } from "./password-form";

export const generateMetadata = pageTitle("Password and security");

export default async function PasswordSecurityPage({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string; confirm?: string }> }) {
  const [{ t }, , , sp] = await Promise.all([getT(), getProfile(), getSettings(), searchParams]);
  const supabase = await createClient();
  const [{ data: auth }, { data: factors }] = await Promise.all([supabase.auth.getUser(), supabase.auth.mfa.listFactors()]);
  const demo = isDemoAccount(auth.user?.email);
  const on = (factors?.totp ?? []).some((f) => f.status === "verified");
  const saved = sp.saved === "password" ? t("Your password is changed. Use the new one next time you sign in.") : sp.saved === "others" ? t("You are signed out of all other devices.") : null;
  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <SectionTop title={t("Password and security")} saved={saved} error={Boolean(sp.error)} />
      </div>
      {demo ? (
        <p className="rounded-md border-2 border-line bg-white p-4 text-slate-800">{t("This is a shared demo account, so its password cannot be changed and other devices cannot be signed out. Both work on real accounts.")}</p>
      ) : (
        <>
          <section className="space-y-3">
            <h2 className="text-lg font-semibold">{t("Change password")}</h2>
            <PasswordForm />
          </section>
          <section id="other-devices" className="space-y-3">
            <h2 className="text-lg font-semibold">{t("Other devices")}</h2>
            <p className="text-slate-700">{t("Signs you out on every other computer and phone. You stay signed in here.")}</p>
            {sp.confirm === "others" ? (
              <div className="space-y-3 rounded-md border-2 border-line p-4">
                <p className="font-semibold">{t("Sign out of all other devices? Anyone using your account elsewhere must sign in again.")}</p>
                <div className="flex flex-wrap gap-3">
                  <form action={signOutOthers}>
                    <button type="submit" className="btn-primary">{t("Yes, sign out other devices")}</button>
                  </form>
                  <Link prefetch={false} href="/account/security" className="btn-secondary no-underline">{t("Cancel")}</Link>
                </div>
              </div>
            ) : (
              <Link prefetch={false} href="/account/security?confirm=others#other-devices" className="btn-secondary no-underline">{t("Sign out of other devices")}</Link>
            )}
          </section>
        </>
      )}
      <section className="space-y-2">
        <h2 className="text-lg font-semibold">{t("Two-step sign-in")}</h2>
        <p className="text-slate-700">{on ? t("Two-step sign-in is on.") : t("Two-step sign-in is off.")}</p>
        <Link prefetch={false} href="/security" className="inline-flex min-h-11 items-center">{on ? t("Manage two-step sign-in") : t("Set up two-step sign-in")}</Link>
      </section>
    </div>
  );
}
