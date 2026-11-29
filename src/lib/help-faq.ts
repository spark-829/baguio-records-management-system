import { LEGAL_VARS } from "./legal";
import type { Role } from "./types";

export type FaqGroup = "signin" | "accounts" | "tracking" | "privacy" | "work";

/** Group order on screen; labels are English keys for t(). */
export const FAQ_GROUPS: { key: FaqGroup; label: string }[] = [
  { key: "work", label: "Working with records" },
  { key: "signin", label: "Signing in" },
  { key: "accounts", label: "Accounts" },
  { key: "tracking", label: "Tracking a document" },
  { key: "privacy", label: "Privacy and safety" },
];

export interface FaqItem {
  id: string;
  group: FaqGroup;
  q: string;
  a: string;
  vars?: Record<string, string | number>;
  link?: { href: string; label: string };
  signedInOnly?: boolean;
  roles?: Role[];
}

/** Common questions in plain English (keys for t()). Items without signedInOnly also show on the sign-in page. */
export const FAQ: FaqItem[] = [
  {
    id: "forgot", group: "signin",
    q: "I forgot my password. What do I do?",
    a: "Press Forgot password? under the password box and type your work email. The administrator checks who you are through your office, then helps you set a new password.",
    link: { href: "/login/forgot", label: "Ask for password help" },
  },
  {
    id: "locked", group: "signin",
    q: "Why is my account locked?",
    a: "After {n} wrong passwords the account locks for {m} minutes, so nobody can guess it. Wait and try again, or ask the administrator to unlock it.",
    vars: { n: LEGAL_VARS.tries, m: LEGAL_VARS.lockMinutes },
  },
  {
    id: "idle", group: "signin",
    q: "Why was I signed out by itself?",
    a: "If the computer is not used for {n} minutes, the system signs you out to keep records safe. A message appears a minute before. Sign in again; what you saved is kept.",
    vars: { n: LEGAL_VARS.idleMinutes },
  },
  {
    id: "phone", group: "signin",
    q: "Can I use the system on my phone?",
    a: "Yes. It works in the web browser of any phone, tablet or computer. Nothing needs to be installed.",
  },
  {
    id: "new", group: "accounts",
    q: "I am new. How do I get an account?",
    a: "Ask the administrator to make your own account. Your office head confirms your role. Accounts are never shared, because every action is recorded with your name.",
  },
  {
    id: "share", group: "accounts",
    q: "Can I use a co-worker's account?",
    a: "No. Every record you open and every change is logged with the account's name. Using another person's account makes the log wrong and is against the Terms of use.",
    link: { href: "/terms", label: "Terms of use" },
  },
  {
    id: "moved", group: "accounts",
    q: "I moved to another office or my job changed. What now?",
    a: "Ask the administrator to update your office and role. Until then you see the records of your old office.",
  },
  {
    id: "track", group: "tracking",
    q: "I filed a document. How do I see where it is?",
    a: "You do not need an account. Open Track your document and type the tracking number printed on your receipt.",
    link: { href: "/track", label: "Track your document" },
  },
  {
    id: "lost", group: "tracking",
    q: "I lost my receipt and tracking number.",
    a: "Go back to the office where you filed it, or to the Records Section, and give your name and the date you filed. Staff can look it up for you.",
  },
  {
    id: "time", group: "tracking",
    q: "How long will my request take?",
    a: "Each service has a set processing time under the Anti-Red Tape Act: simple, complex or highly technical. The tracking page shows the due date, counting working days only.",
  },
  {
    id: "who", group: "privacy",
    q: "Who can see my personal information?",
    a: "Only staff who work on your document. Names in lists are shortened, confidential records stay with the offices handling them, and every view is logged.",
    link: { href: "/privacy", label: "Privacy notice" },
  },
  {
    id: "demo", group: "privacy",
    q: "Is this an official City Government system?",
    a: "No. This is a portfolio demo and all data is made up. Do not type real personal information.",
  },
  {
    id: "msg", group: "privacy",
    q: "What should I not write to the administrator?",
    a: "Passwords, ID numbers or what a confidential record says. Give the tracking number instead; the administrator can look it up.",
  },
  {
    id: "see", group: "work", signedInOnly: true,
    q: "Why can I not find a document?",
    a: "Each office sees its own records and the ones sent to it. Confidential records are limited further. Ask the office that has it, or your office head.",
  },
  {
    id: "colors", group: "work", signedInOnly: true,
    q: "What do the colors of the due dates mean?",
    a: "Red is late, orange is due within 7 days and green is on track. Due dates count working days only.",
  },
  {
    id: "wrong", group: "work", signedInOnly: true, roles: ["records_officer", "dept_head", "staff"],
    q: "I sent a document to the wrong office. Can I fix it?",
    a: "Ask the office that received it to press Send back to … in the Actions box. Every move stays in the history, so nothing is lost.",
  },
  {
    id: "assign", group: "work", signedInOnly: true, roles: ["dept_head"],
    q: "How do I give a document to someone in my office?",
    a: "Open the document, open Assign a person in the Actions box, choose the person and press Assign. They see it under Assigned to me.",
  },
  {
    id: "box", group: "work", signedInOnly: true, roles: ["records_officer"],
    q: "Where do I record the box a paper copy is in?",
    a: "Open the record and press Put in a box under Details, then type the code on the box label.",
  },
  {
    id: "viewer", group: "work", signedInOnly: true, roles: ["viewer"],
    q: "Why can I not change anything?",
    a: "Your account can view records only. If your work needs more, ask your office head to request it from the administrator.",
  },
  {
    id: "ai", group: "work", signedInOnly: true,
    q: "Does the assistant see confidential records?",
    a: "No. It looks only at documents you are allowed to see, and confidential records are kept out of it.",
  },
  {
    id: "inbox", group: "work", signedInOnly: true, roles: ["admin"],
    q: "Where do messages to the administrator go?",
    a: "To People, then Messages. Answer the person through their office or the contact they gave, then press Mark handled.",
    link: { href: "/admin/messages", label: "Messages" },
  },
];

/** Public visitors get items not marked signedInOnly; signed-in people get every item that fits their role. */
export function faqFor(who: { signedIn: false } | { signedIn: true; role: Role }): FaqItem[] {
  if (!who.signedIn) return FAQ.filter((i) => !i.signedInOnly);
  const role = who.role;
  return FAQ.filter((i) => !i.roles || i.roles.includes(role));
}

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Keeps the items whose question and answer contain every word typed (ignoring case and accents). */
export function searchFaq<T extends { q: string; a: string }>(items: T[], query: string): T[] {
  const words = norm(query).split(/\s+/).filter((w) => w.length >= 2);
  if (words.length === 0) return items;
  return items.filter((i) => {
    const hay = norm(`${i.q} ${i.a}`);
    return words.every((w) => hay.includes(w));
  });
}

/** Groups in the given order, empty groups dropped, item order kept. */
export function groupFaq<T extends { group: string }>(items: T[], order: string[]): { group: string; items: T[] }[] {
  return order.map((group) => ({ group, items: items.filter((i) => i.group === group) })).filter((g) => g.items.length > 0);
}

export type FaqView = { id: string; q: string; a: string; link?: { href: string; label: string } };

/** Translates and groups items for the screen (server side). Returns the props of HelpCenter. */
export function buildFaqGroups(items: FaqItem[], t: (s: string, v?: Record<string, string | number>) => string): { label: string; items: FaqView[] }[] {
  return groupFaq(items, FAQ_GROUPS.map((g) => g.key)).map((g) => ({
    label: t(FAQ_GROUPS.find((x) => x.key === g.group)!.label),
    items: g.items.map((i) => ({
      id: i.id,
      q: t(i.q, i.vars),
      a: t(i.a, i.vars),
      ...(i.link ? { link: { href: i.link.href, label: t(i.link.label) } } : {}),
    })),
  }));
}
