"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/client";
import { CONTACT_TOPICS, MESSAGE_MAX, type ContactField } from "@/lib/contact-admin";
import { sendAdminMessage } from "@/app/contact/actions";

const ORDER: ContactField[] = ["name", "replyTo", "topic", "message"];
const FIELD_ID: Record<ContactField, string> = { name: "ca-name", replyTo: "ca-reply", topic: "ca-topic", message: "ca-message" };

/** Inline "Message the administrator" form (no mail program). Collapsible on the sign-in page. */
export function ContactAdmin({ signedIn, who, page, collapsible = false }: { signedIn: boolean; who?: string; page: "/login" | "/help"; collapsible?: boolean }) {
  const t = useT();
  const [open, setOpen] = useState(!collapsible);
  const [formKey, setFormKey] = useState(0);
  const toggle = useRef<HTMLButtonElement>(null);
  const focusNext = useRef(false);

  // The empty-state link on the help list jumps here with #contact-admin; open the form then.
  useEffect(() => {
    if (!collapsible) return;
    const check = () => {
      if (window.location.hash === "#contact-admin") {
        focusNext.current = true;
        setOpen(true);
      }
    };
    check();
    window.addEventListener("hashchange", check);
    return () => window.removeEventListener("hashchange", check);
  }, [collapsible]);

  return (
    <div id="contact-admin" className="scroll-mt-4">
      {collapsible && (
        <button ref={toggle} type="button" className="btn-secondary" aria-expanded={open} aria-controls="contact-admin-form" onClick={() => { if (open && window.location.hash === "#contact-admin") history.replaceState(null, "", window.location.pathname + window.location.search); focusNext.current = !open; setOpen(!open); }}>
          {t("Message the administrator")}
        </button>
      )}
      <div id="contact-admin-form" hidden={!open} className={collapsible ? "mt-3" : ""}>
        {open && (
          <ContactForm
            key={formKey}
            t={t}
            signedIn={signedIn}
            who={who}
            page={page}
            autoFocusFirst={collapsible && focusNext.current}
            onAgain={() => setFormKey((k) => k + 1)}
          />
        )}
      </div>
    </div>
  );
}

function ContactForm({ t, signedIn, who, page, autoFocusFirst, onAgain }: { t: ReturnType<typeof useT>; signedIn: boolean; who?: string; page: string; autoFocusFirst: boolean; onAgain: () => void }) {
  const [state, action, pending] = useActionState(sendAdminMessage, undefined);
  const invalid = state?.status === "invalid" ? state : null;
  // The page reloads the fields after an action, so every answer except "sent" brings the typed text back.
  const values = state && state.status !== "sent" ? state.values : {};
  const errors = invalid?.errors ?? {};
  const [len, setLen] = useState(values.message?.length ?? 0);
  const rootRef = useRef<HTMLFormElement>(null);
  const sentRef = useRef<HTMLDivElement>(null);
  const sent = state?.status === "sent";
  // The send button disappears with the form, so move focus to the confirmation and it gets read out.
  useEffect(() => {
    if (sent) sentRef.current?.focus();
  }, [sent]);

  // After an invalid submit, focus the first invalid field.
  useEffect(() => {
    if (!invalid) return;
    const first = ORDER.find((f) => invalid.errors[f]);
    if (first) document.getElementById(FIELD_ID[first])?.focus();
  }, [invalid]);
  useEffect(() => {
    if (autoFocusFirst) rootRef.current?.querySelector<HTMLElement>("input:not([type=hidden]), select, textarea")?.focus();
  }, [autoFocusFirst]);

  if (state?.status === "sent") {
    return (
      <div ref={sentRef} tabIndex={-1} role="status" className="rounded-lg border border-emerald-300 bg-emerald-50 p-4 text-emerald-900">
        <p><strong>{t("Message sent.")}</strong></p>
        <p className="mt-1">{signedIn ? t("The administrator will contact you through your office.") : t("The administrator will answer you at the email or number you gave.")}</p>
        <button type="button" className="btn-secondary mt-3" onClick={onAgain}>{t("Write another message")}</button>
      </div>
    );
  }

  const err = (f: ContactField) =>
    errors[f] ? (
      <p id={`${FIELD_ID[f]}-err`} className="mt-1 text-sm font-medium text-red-800">{t(errors[f]!, { n: MESSAGE_MAX })}</p>
    ) : null;
  const aria = (f: ContactField, extra?: string) => ({
    "aria-invalid": errors[f] ? true : undefined,
    "aria-describedby": [extra, errors[f] ? `${FIELD_ID[f]}-err` : ""].filter(Boolean).join(" ") || undefined,
  });

  return (
    <form ref={rootRef} action={action} noValidate className="space-y-4">
      <input type="hidden" name="signed" value={signedIn ? "1" : "0"} />
      <input type="hidden" name="page" value={page} />
      {signedIn ? (
        <p>{t("Sending as {name}. The administrator sees your name and office.", { name: who ?? "" })}</p>
      ) : (
        <>
          <div>
            <label className="label" htmlFor="ca-name">{t("Your name")}</label>
            <input key={`n-${values.name ?? ""}`} className="input" id="ca-name" name="name" autoComplete="name" maxLength={100} defaultValue={values.name ?? ""} {...aria("name")} />
            {err("name")}
          </div>
          <div>
            <label className="label" htmlFor="ca-reply">{t("Email or mobile number")}</label>
            <p id="ca-reply-hint" className="text-sm text-slate-700">{t("Used only to answer you.")}</p>
            <input key={`r-${values.replyTo ?? ""}`} className="input" id="ca-reply" name="replyTo" autoComplete="email" maxLength={254} defaultValue={values.replyTo ?? ""} {...aria("replyTo", "ca-reply-hint")} />
            {err("replyTo")}
          </div>
        </>
      )}
      <div>
        <label className="label" htmlFor="ca-topic">{t("What is it about?")}</label>
        <select key={`t-${values.topic ?? ""}`} className="input" id="ca-topic" name="topic" defaultValue={values.topic ?? ""} {...aria("topic")}>
          <option value="">{t("Choose one")}</option>
          {CONTACT_TOPICS.map((c) => (
            <option key={c.key} value={c.key}>{t(c.label)}</option>
          ))}
        </select>
        {err("topic")}
      </div>
      <div>
        <label className="label" htmlFor="ca-message">{t("Your message")}</label>
        <p id="ca-message-hint" className="text-sm text-slate-700">
          {t("If it is about a document, give the tracking number. Do not type passwords, ID numbers or what a confidential record says. Long ID numbers are hidden before sending.")}
        </p>
        <textarea
          key={`m-${values.message ?? ""}`}
          className="input"
          id="ca-message"
          name="message"
          rows={5}
          maxLength={MESSAGE_MAX}
          defaultValue={values.message ?? ""}
          onChange={(e) => setLen(e.target.value.length)}
          {...aria("message", "ca-message-hint")}
        />
        <p className="mt-1 text-sm text-slate-700">{t("{n} of {max} characters", { n: len, max: MESSAGE_MAX })}</p>
        {err("message")}
      </div>
      {state?.status === "limit" && (
        <p role="alert" className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900">
          {t("You have sent several messages in the last hour. Please wait, then try again.")}
        </p>
      )}
      {state?.status === "failed" && (
        <p role="alert" className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm font-medium text-red-900">
          {t("The message could not be sent. Try again in a few minutes.")}
        </p>
      )}
      <button className="btn-primary" disabled={pending}>{pending ? t("Sending…") : t("Send message")}</button>
    </form>
  );
}
