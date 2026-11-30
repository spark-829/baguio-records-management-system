"use client";

import { Fragment, useId, useMemo, useState } from "react";
import { useT } from "@/lib/i18n/client";
import { searchFaq } from "@/lib/help-faq";

type Item = { id: string; q: string; a: string; link?: { href: string; label: string } };
type Group = { label: string; items: Item[] };

/**
 * One search box over grouped question accordions. Text arrives already translated from the server.
 * `folded`: the full list starts hidden behind a toggle (sign-in page) so the page stays short;
 * typing in the search box still shows the matching questions.
 */
export function HelpCenter({ groups, contactHref, folded = false }: { groups: Group[]; contactHref?: string; folded?: boolean }) {
  const t = useT();
  const id = useId();
  const listId = `${id}-list`;
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(!folded);
  const typed = query.trim().length > 0;
  const total = groups.reduce((n, g) => n + g.items.length, 0);
  const showList = typed || open;

  const shown = useMemo(() => {
    const flat = groups.flatMap((g, gi) => g.items.map((i) => ({ ...i, gi })));
    const hits = new Set(searchFaq(flat, query).map((i) => i.id));
    return groups.map((g) => ({ ...g, items: g.items.filter((i) => hits.has(i.id)) })).filter((g) => g.items.length > 0);
  }, [groups, query]);
  const count = shown.reduce((n, g) => n + g.items.length, 0);

  return (
    <div className="mt-3">
      <label className="label" htmlFor={id}>{t("Search common questions")}</label>
      <input id={id} type="search" className="input" autoComplete="off" value={query} onChange={(e) => setQuery(e.target.value)} />
      <p aria-live="polite" className={typed ? "mt-1 text-sm text-slate-700" : "sr-only"}>
        {!typed ? "" : count === 0 ? t("No question matches those words. Try another word.") : count === 1 ? t("1 question matches") : t("{n} questions match", { n: count })}
      </p>
      {typed && count === 0 && (
        <p className="mt-2 text-slate-800">
          <NoMatch text={t("No question matches those words. Try another word or {link}.")} plain={t("No question matches those words. Try another word.")} href={contactHref} link={t("send a message to the administrator")} />
        </p>
      )}
      {folded && !typed && (
        <button type="button" className="btn-secondary mt-3" aria-expanded={open} aria-controls={listId} onClick={() => setOpen(!open)}>
          {open ? t("Hide common questions") : t("Show all {n} common questions", { n: total })}
        </button>
      )}
      <div id={listId} hidden={!showList}>
      {shown.map((g) => (
        <div key={g.label}>
          <h3 className="mt-4 font-semibold">{g.label}</h3>
          {g.items.map((i) => (
            <details key={i.id + (typed ? "-s" : "")} className="group border-b border-slate-200" open={typed && count <= 3 ? true : undefined}>
              <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-3 py-2 font-medium">
                <span>{i.q}</span>
                <svg aria-hidden="true" viewBox="0 0 20 20" className="h-5 w-5 shrink-0 fill-none stroke-current stroke-2 group-open:rotate-180 motion-safe:transition-transform">
                  <path d="M5 8l5 5 5-5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </summary>
              <p className="pb-2 text-slate-700">{i.a}</p>
              {i.link && (
                <p className="pb-3">
                  <a href={i.link.href} className="font-semibold text-brand-700 underline">{i.link.label}</a>
                </p>
              )}
            </details>
          ))}
        </div>
      ))}
      </div>
    </div>
  );
}

/** "...or {link}." as one translatable sentence; without a contact link the plain sentence is shown. */
function NoMatch({ text, plain, href, link }: { text: string; plain: string; href?: string; link: string }) {
  if (!href) return <>{plain}</>;
  return (
    <>
      {text.split(/(\{link\})/).map((part, i) =>
        part === "{link}" ? (
          <Fragment key={i}>
            <a href={href} className="font-semibold text-brand-700 underline">{link}</a>
          </Fragment>
        ) : (
          part
        ),
      )}
    </>
  );
}
