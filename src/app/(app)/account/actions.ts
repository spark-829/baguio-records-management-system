"use server";

import { redirect } from "next/navigation";
import { createClient as createJsClient } from "@supabase/supabase-js";
import { getProfile, getSettings, isAuditOnly } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { getT } from "@/lib/i18n/server";
import { isDemoAccount } from "@/lib/demo-accounts";
import { savePrefs } from "@/lib/prefs-server";
import { parseAlertsForm, parseAssistantForm, parseDateTimeForm, parseStartForm, passwordErrors, showsBell, type Prefs } from "@/lib/account-prefs";

async function saveSection(section: string, patch: Partial<Prefs> | null, uid: string): Promise<never> {
  if (!patch) redirect(`/account/${section}?error=1`);
  await savePrefs(uid, patch);
  redirect(`/account/${section}?saved=1`);
}

export async function saveStart(fd: FormData) {
  const me = await getProfile();
  return saveSection("start", parseStartForm(fd, me), me.id);
}

export async function saveAlerts(fd: FormData) {
  const me = await getProfile();
  if (!showsBell(me)) redirect("/account");
  return saveSection("alerts", parseAlertsForm(fd), me.id);
}

export async function saveAssistant(fd: FormData) {
  const me = await getProfile();
  if (isAuditOnly(me)) redirect("/account");
  return saveSection("assistant", parseAssistantForm(fd), me.id);
}

export async function saveDateTime(fd: FormData) {
  const me = await getProfile();
  return saveSection("date-time", parseDateTimeForm(fd), me.id);
}

export type PwState = { errors?: { current?: string; next?: string } } | undefined;

/** Changes the password after checking the current one the same way the sign-in page does (lockout, Auth-hook ticket, failed-attempt count). */
export async function changePassword(_prev: PwState, fd: FormData): Promise<PwState> {
  const me = await getProfile();
  const { t } = await getT();
  const generic = { errors: { current: t("Could not save. Check your connection and try again.") } };
  const current = String(fd.get("current") ?? "");
  const next = String(fd.get("new") ?? "");
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  const email = auth.user?.email?.toLowerCase();
  if (!email) return generic;
  if (isDemoAccount(email)) return { errors: { current: t("This is a shared demo account, so its password cannot be changed and other devices cannot be signed out. Both work on real accounts.") } };

  const bad = passwordErrors(current, next);
  if (bad) return { errors: { current: bad.current && t(bad.current), next: bad.next && t(bad.next) } };

  // Locked accounts are refused first. This call also issues the one-time ticket the Auth hook needs.
  const { data: guard } = await supabase.rpc("rms_login_check", { p_email: email });
  if (guard?.locked) return { errors: { current: t("This account is locked after too many failed sign-ins. Try again in {n} minute(s) or ask an administrator to unlock it.", { n: guard.minutes }) } };

  // Check the current password on a separate client that keeps no session, so the person's cookies are untouched.
  const fresh = createJsClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { error } = await fresh.auth.signInWithPassword({ email, password: current });
  if (error) {
    const { data: fail } = await supabase.rpc("rms_login_failed", { p_email: email });
    if (fail?.locked) return { errors: { current: t("Too many failed sign-ins. This account is locked for {n} minutes.", { n: fail.minutes }) } };
    const s = await getSettings();
    return { errors: { current: t("The current password is wrong. After {a} wrong passwords the account locks for {b} minutes.", { a: s.lockoutThreshold, b: s.lockoutMinutes }) } };
  }
  await fresh.auth.signOut({ scope: "local" });

  const { error: upErr } = await supabase.auth.updateUser({ password: next });
  if (upErr) {
    if (upErr.code === "same_password") return { errors: { next: t("Your new password must be different from the current one") } };
    if (upErr.code === "weak_password") return { errors: { next: t("Your new password must be at least 8 characters") } };
    return generic;
  }
  await supabase.rpc("rms_log_event", { p_table: "password_changed", p_row_id: me.id, p_data: {} });
  redirect("/account/security?saved=password");
}

export async function signOutOthers() {
  const me = await getProfile();
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user?.email || isDemoAccount(auth.user.email)) redirect("/account/security");
  // "others" keeps this device's session and cookies.
  const { error } = await supabase.auth.signOut({ scope: "others" });
  if (error) redirect("/account/security?error=1");
  await supabase.rpc("rms_log_event", { p_table: "signout_others", p_row_id: me.id, p_data: {} });
  redirect("/account/security?saved=others");
}
