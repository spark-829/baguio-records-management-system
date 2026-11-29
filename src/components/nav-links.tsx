"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/client";
import { isActive } from "@/lib/nav";
import { CloseIcon, MenuIcon } from "@/components/icons";
import { useExclusivePanel } from "@/components/use-exclusive-panel";

type NavLink = { href: string; label: string };

type Props = { links: NavLink[]; inline: boolean; signOutSlot?: React.ReactNode };

/**
 * Main menu, after the baguio.gov.ph header. Used twice as a direct child of the header bar so the Menu button comes last in the tab order.
 * - part="inline": white links beside the logo from xl up; a thin white underline slides in from the left on hover and stays under
 *   the current page (`.city-link` in globals.css). The shell CSS hides them while the assistant panel is docked.
 * - part="menu": the Menu button and a teal panel that drops from the header, below xl, or at every width when there are too many
 *   links to fit inline (see `inlineNav`). The current page shows a short white dash after its name, as on the city site.
 */
export function NavLinks({ part, ...props }: Props & { part: "inline" | "menu" }) {
  return part === "inline" ? <InlineLinks {...props} /> : <MenuSheet {...props} />;
}

function InlineLinks({ links, inline }: Props) {
  const path = usePathname();
  const t = useT();
  if (!inline) return null;
  return (
    <nav aria-label={t("Main menu")} className="shell-nav-inline hidden items-center gap-6 xl:flex">
      {links.map((l) => {
        const active = isActive(path, l.href);
        return (
          <Link
            prefetch={false}
            key={l.href}
            href={l.href}
            aria-current={active ? "page" : undefined}
            className={`city-link ${active ? "font-semibold" : "font-medium"}`}
          >
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}

/** Marks the page as scrolled (html[data-scrolled]) so the header can show its shadow, as the city site does. */
export function HeaderScrollState() {
  useEffect(() => {
    const root = document.documentElement;
    const update = () => root.toggleAttribute("data-scrolled", window.scrollY > 8);
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => {
      window.removeEventListener("scroll", update);
      root.removeAttribute("data-scrolled");
    };
  }, []);
  return null;
}

function MenuSheet({ links, inline, signOutSlot }: Props) {
  const path = usePathname();
  const t = useT();
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);

  useEffect(() => setOpen(false), [path]);
  useExclusivePanel("menu", open, close);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (button.current?.contains(target) || sheet.current?.contains(target)) return;
      setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDown);
    };
  }, [open]);

  return (
    <>
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls="main-menu"
        aria-label={open ? t("Close menu") : t("Menu")}
        title={open ? t("Close menu") : t("Menu")}
        onClick={() => setOpen((o) => !o)}
        className={`shell-menu h-11 w-11 shrink-0 items-center justify-center rounded-lg hover:bg-white/10 ${inline ? "inline-flex xl:hidden" : "inline-flex"}`}
      >
        {open ? <CloseIcon /> : <MenuIcon />}
      </button>
      {open && (
        <div
          ref={sheet}
          id="main-menu"
          className={`shell-sheet sheet-drop absolute inset-x-0 top-full z-50 max-h-[calc(100dvh-10rem)] overflow-y-auto overscroll-contain border-t border-white/20 bg-brand-700 text-base text-white shadow-lg ${inline ? "xl:hidden" : ""}`}
        >
          <nav aria-label={t("Main menu")} className="mx-auto flex max-w-7xl flex-col px-4 py-3">
            {links.map((l) => {
              const active = isActive(path, l.href);
              return (
                <Link
                  prefetch={false}
                  key={l.href}
                  href={l.href}
                  aria-current={active ? "page" : undefined}
                  className={`city-menu-link flex min-h-12 items-center rounded-lg px-3 text-white hover:bg-white/10 ${active ? "font-semibold" : "font-medium"}`}
                >
                  <span className="city-dash">{l.label}</span>
                </Link>
              );
            })}
            {signOutSlot && <div className="mt-2 border-t border-white/20 pt-2 sm:hidden">{signOutSlot}</div>}
          </nav>
        </div>
      )}
    </>
  );
}
