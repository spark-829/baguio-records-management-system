"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { useT } from "@/lib/i18n/client";
import { changePassword } from "../actions";

function Submit() {
  const t = useT();
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn-primary" disabled={pending}>
      {pending ? t("Saving…") : t("Change password")}
    </button>
  );
}

export function PasswordForm() {
  const t = useT();
  const [state, action] = useActionState(changePassword, undefined);
  const [show, setShow] = useState(false);
  const summary = useRef<HTMLDivElement>(null);
  const errors = state?.errors;
  useEffect(() => {
    if (errors?.current || errors?.next) summary.current?.focus();
  }, [errors]);

  return (
    <form action={action} className="space-y-4" noValidate>
      {(errors?.current || errors?.next) && (
        <div ref={summary} tabIndex={-1} role="alert" className="rounded-md border-2 border-red-700 bg-red-50 p-4">
          <h3 className="font-bold text-red-900">{t("There is a problem")}</h3>
          <ul className="mt-1 list-disc pl-5">
            {errors.current && <li><a href="#pw-current">{errors.current}</a></li>}
            {errors.next && <li><a href="#pw-new">{errors.next}</a></li>}
          </ul>
        </div>
      )}
      <div>
        <label htmlFor="pw-current" className="font-semibold">{t("Current password")}</label>
        {errors?.current && <p id="pw-current-err" className="font-semibold text-red-800">{errors.current}</p>}
        <input
          id="pw-current"
          name="current"
          type="password"
          autoComplete="current-password"
          className="input mt-1"
          aria-invalid={errors?.current ? true : undefined}
          aria-describedby={errors?.current ? "pw-current-err" : undefined}
        />
      </div>
      <div>
        <label htmlFor="pw-new" className="font-semibold">{t("New password")}</label>
        <p id="pw-new-hint" className="text-sm text-slate-700">{t("At least 8 characters. A short sentence is easy to remember.")}</p>
        {errors?.next && <p id="pw-new-err" className="font-semibold text-red-800">{errors.next}</p>}
        <div className="mt-1 flex gap-2">
          <input
            id="pw-new"
            name="new"
            type={show ? "text" : "password"}
            autoComplete="new-password"
            className="input"
            aria-invalid={errors?.next ? true : undefined}
            aria-describedby={errors?.next ? "pw-new-hint pw-new-err" : "pw-new-hint"}
          />
          <button type="button" className="btn-secondary shrink-0" aria-pressed={show} onClick={() => setShow((s) => !s)}>
            {show ? t("Hide") : t("Show")}
          </button>
        </div>
      </div>
      <Submit />
    </form>
  );
}
