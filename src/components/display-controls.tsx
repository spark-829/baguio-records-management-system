"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { LangToggle } from "@/components/lang-toggle";
import { Segmented } from "@/components/segmented";
import { useT } from "@/lib/i18n/client";
import { CONTRAST_COOKIE, TEXT_COOKIE, type Contrast, type TextSize } from "@/lib/account-prefs";

const ROW = "flex flex-wrap items-center justify-between gap-x-4 gap-y-2";
const LABEL = "text-sm font-semibold text-slate-800";

/** Language, Text size and High contrast. They apply at once and are kept in cookies on this device (the menu and /account/display). */
export function DisplayControls({ text, contrast, hints = false }: { text: TextSize; contrast: Contrast; hints?: boolean }) {
  const t = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [size, setSize] = useState<TextSize>(text);
  // saved: the cookie choice (null = follow the system setting); high: what the switch shows.
  const [saved, setSaved] = useState<Contrast>(contrast);
  const [high, setHigh] = useState<"on" | "off">(contrast === "high" ? "on" : "off");
  const [msg, setMsg] = useState("");

  useEffect(() => setSize(text), [text]);
  useEffect(() => {
    setSaved(contrast);
    // With no saved choice, show what is really on screen: the system may ask for more contrast (globals.css follows it).
    const sys = contrast === null && typeof window !== "undefined" && window.matchMedia?.("(prefers-contrast: more)").matches;
    setHigh(contrast === "high" || sys ? "on" : "off");
  }, [contrast]);

  const save = (name: string, value: string) => {
    document.cookie = `${name}=${value}; path=/; max-age=31536000; samesite=lax`;
  };

  const chooseSize = (v: TextSize) => {
    if (v === size) return;
    setSize(v);
    save(TEXT_COOKIE, v);
    if (v === "large") document.documentElement.dataset.text = "large";
    else delete document.documentElement.dataset.text;
    start(() => router.refresh());
    setMsg(t("Text size: {v}", { v: t(v === "large" ? "Large" : "Normal") }));
  };

  const chooseContrast = (v: "on" | "off") => {
    const c = v === "on" ? "high" : "off";
    if (c === saved) return;
    setSaved(c);
    setHigh(v);
    save(CONTRAST_COOKIE, c);
    document.documentElement.dataset.contrast = c;
    start(() => router.refresh());
    setMsg(t("High contrast: {v}", { v: t(v === "on" ? "On" : "Off") }));
  };

  return (
    <div className="space-y-3">
      <div className={ROW}>
        <div className={LABEL}>{t("Language")}</div>
        <LangToggle />
      </div>
      <div className={ROW}>
        <div>
          <div className={LABEL}>{t("Text size")}</div>
          {hints && <p className="max-w-md text-sm text-slate-700">{t("Makes all text and buttons bigger on every page.")}</p>}
        </div>
        <Segmented
          label={t("Text size")}
          options={[{ value: "normal" as TextSize, label: t("Normal") }, { value: "large" as TextSize, label: t("Large") }]}
          value={size}
          onChange={chooseSize}
          pending={pending}
        />
      </div>
      <div className={ROW}>
        <div>
          <div className={LABEL}>{t("High contrast")}</div>
          {hints && <p className="max-w-md text-sm text-slate-700">{t("Darker text and borders, and underlined links. Easier to read in bright rooms or with weaker eyesight.")}</p>}
        </div>
        <Segmented
          label={t("High contrast")}
          options={[{ value: "off" as const, label: t("Off") }, { value: "on" as const, label: t("On") }]}
          value={high}
          onChange={chooseContrast}
          pending={pending}
        />
      </div>
      <p role="status" className="sr-only">{msg}</p>
    </div>
  );
}
