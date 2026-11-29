import { maskIdNumbers } from "./ai-redact";

/** Topics for "Message the administrator" (labels are English keys for t()). */
export const CONTACT_TOPICS = [
  { key: "signin", label: "Signing in or password" },
  { key: "account", label: "My account or access" },
  { key: "document", label: "Finding or tracking a document" },
  { key: "problem", label: "Something is not working" },
  { key: "other", label: "Something else" },
] as const;

export type ContactTopic = (typeof CONTACT_TOPICS)[number]["key"];
export const CONTACT_PAGES = ["/login", "/help"] as const;
export const MESSAGE_MAX = 1000;
export type ContactField = "name" | "replyTo" | "topic" | "message";

export type ContactResult =
  | { ok: true; value: { name: string | null; replyTo: string | null; topic: ContactTopic; message: string; page: string | null } }
  | { ok: false; errors: Partial<Record<ContactField, string>> };

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/** Checks the contact form. Errors are English keys for t(); the message errors take {n}. */
export function validateContact(
  input: { name?: unknown; replyTo?: unknown; topic?: unknown; message?: unknown; page?: unknown },
  signedIn: boolean,
): ContactResult {
  const errors: Partial<Record<ContactField, string>> = {};
  const topic = CONTACT_TOPICS.find((x) => x.key === input.topic)?.key;
  if (!topic) errors.topic = "Choose what your message is about.";

  const message = str(input.message);
  if (message.length < 5) errors.message = "Write your message (at least 5 characters).";
  else if (message.length > MESSAGE_MAX) errors.message = "Keep the message under {n} characters.";

  let name: string | null = null;
  let replyTo: string | null = null;
  if (!signedIn) {
    name = str(input.name);
    replyTo = str(input.replyTo);
    if (name.length < 2) errors.name = "Enter your name.";
    else if (name.length > 100) errors.name = "Keep your name under 100 characters.";
    if (replyTo.length < 5 || replyTo.length > 254) errors.replyTo = "Enter an email or mobile number so the administrator can answer you.";
  }

  if (Object.keys(errors).length > 0 || !topic) return { ok: false, errors };
  const page = (CONTACT_PAGES as readonly unknown[]).includes(input.page) ? (input.page as string) : null;
  return { ok: true, value: { name, replyTo, topic, message: maskIdNumbers(message), page } };
}
