"use client";

import { useFormStatus } from "react-dom";
import { useT } from "@/lib/i18n/client";

export function SaveButton({ label }: { label: string }) {
  const t = useT();
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn-primary" disabled={pending}>
      {pending ? t("Saving…") : label}
    </button>
  );
}
