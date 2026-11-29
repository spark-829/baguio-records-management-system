"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { LANGS, LANG_COOKIE } from "@/lib/i18n/core";
import { useLang } from "@/lib/i18n/client";
import { Segmented } from "@/components/segmented";

/**
 * Two big buttons, "English" and "Filipino". The choice is saved in a cookie for a year,
 * so the site opens in the same language next time, on this computer or phone.
 */
export function LangToggle({ dark = false }: { dark?: boolean }) {
  const lang = useLang();
  const router = useRouter();
  const [pending, start] = useTransition();

  const choose = (code: string) => {
    if (code === lang) return;
    document.cookie = `${LANG_COOKIE}=${code}; path=/; max-age=31536000; samesite=lax`;
    start(() => router.refresh());
  };

  return (
    <Segmented
      label="Language / Wika"
      options={LANGS.map((l) => ({ value: l.code, label: l.label, lang: l.code }))}
      value={lang}
      onChange={choose}
      pending={pending}
      dark={dark}
    />
  );
}
