"use client";

import { useEffect, useState } from "react";
import { clearChat, useChatHistory } from "@/lib/chat-store";
import { useT } from "@/lib/i18n/client";

export function ClearChat({ userId }: { userId: string }) {
  const t = useT();
  const turns = useChatHistory(userId);
  const [mounted, setMounted] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [done, setDone] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;
  if (done) return <p role="status" className="font-semibold text-emerald-900">{t("Chat cleared.")}</p>;
  if (!turns.length) return <p className="text-slate-700">{t("There is no chat to clear.")}</p>;
  if (!confirm)
    return (
      <button type="button" onClick={() => setConfirm(true)} className="btn border-2 border-red-700 bg-white text-red-800 hover:bg-red-50">
        {t("Clear chat now")}
      </button>
    );
  return (
    <div className="space-y-3 rounded-md border-2 border-red-700 p-4">
      <p className="font-semibold">{t("Clear the chat? This cannot be undone.")}</p>
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          className="btn border-2 border-red-700 bg-red-700 text-white hover:bg-red-800"
          onClick={() => {
            clearChat(userId);
            setDone(true);
          }}
        >
          {t("Yes, clear the chat")}
        </button>
        <button type="button" className="btn-secondary" onClick={() => setConfirm(false)}>{t("Cancel")}</button>
      </div>
    </div>
  );
}
