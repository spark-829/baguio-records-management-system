import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { CONTRAST_COOKIE, PREFS_COOKIE, TEXT_COOKIE, asContrast, asText, parsePrefs, serializePrefs, type Prefs } from "./account-prefs";

/** Per-device display choices (text size, contrast): the same on every account on this computer or phone. */
export const getDisplay = cache(async () => {
  const c = await cookies();
  return { text: asText(c.get(TEXT_COOKIE)?.value), contrast: asContrast(c.get(CONTRAST_COOKIE)?.value) };
});

/** The signed-in person's settings from the rms-prefs cookie (defaults when it is missing, broken or saved for someone else). */
export const getPrefs = cache(async (uid: string): Promise<Prefs> => parsePrefs((await cookies()).get(PREFS_COOKIE)?.value, uid));

/** Merges a change into the current settings and saves the cookie for a year. Server actions only. */
export async function savePrefs(uid: string, patch: Partial<Prefs>): Promise<void> {
  const c = await cookies();
  const next = { ...parsePrefs(c.get(PREFS_COOKIE)?.value, uid), ...patch };
  c.set(PREFS_COOKIE, serializePrefs(uid, next), { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 31536000 });
}
