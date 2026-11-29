"use client";
import { useRef, useState, type ReactNode } from "react";
import { formTarget, isNavigationClick } from "@/lib/nav-progress";

/** Dims the report while a filter link or the filter form loads the next view. `stamp` = the render time of the report: every server render changes it, so the dim always ends. */
export function ReportPending({ stamp, children }: { stamp: string; children: ReactNode }) {
  const [pendingFor, setPendingFor] = useState<string | null>(null);
  const pending = pendingFor === stamp; // a new server render brings a new stamp, which ends the pending state
  return (
    <div
      className="group space-y-4"
      data-pending={pending ? "true" : undefined}
      aria-busy={pending || undefined}
      onClick={(e) => {
        const a = (e.target as Element).closest("a");
        if (a && isNavigationClick(a, e, location.href)) setPendingFor(stamp);
      }}
      onSubmit={(e) => {
        const f = e.target as HTMLFormElement;
        if (formTarget(f.getAttribute("action") ?? "", new FormData(f), location.href)) setPendingFor(stamp);
      }}
    >
      {children}
    </div>
  );
}

/** Tooltips, crosshair and arrow-key reading for the charts inside. Text only (textContent), never HTML. */
export function ChartTips({ children }: { children: ReactNode }) {
  const wrap = useRef<HTMLDivElement>(null);
  const tip = useRef<HTMLDivElement>(null);

  const hide = () => {
    if (tip.current) tip.current.hidden = true;
    wrap.current?.querySelectorAll<SVGLineElement>("[data-cross]").forEach((l) => l.setAttribute("visibility", "hidden"));
  };
  const show = (el: Element, x?: number, y?: number) => {
    const t = tip.current;
    if (!t) return;
    t.textContent = el.getAttribute("data-tip");
    t.hidden = false;
    let px = x;
    let py = y;
    if (px === undefined || py === undefined) {
      const r = el.getBoundingClientRect();
      px = r.left + r.width / 2;
      py = r.top;
    }
    const w = t.offsetWidth;
    const h = t.offsetHeight;
    const left = Math.min(Math.max(8, px - w / 2), Math.max(8, window.innerWidth - w - 8));
    const top = Math.min(Math.max(8, py - h - 12), Math.max(8, window.innerHeight - h - 8));
    t.style.left = left + "px";
    t.style.top = top + "px";
    const cross = el.closest("svg")?.querySelector("[data-cross]");
    const dx = el.getAttribute("data-x");
    if (cross && dx !== null) {
      cross.setAttribute("x1", dx);
      cross.setAttribute("x2", dx);
      cross.setAttribute("visibility", "visible");
    }
  };
  const mark = (e: { target: EventTarget }) => (e.target as Element).closest?.("[data-tip]") ?? null;

  return (
    <div
      ref={wrap}
      onPointerOver={(e) => { const m = mark(e); if (m) show(m, e.clientX, e.clientY); }}
      onPointerMove={(e) => { const m = mark(e); if (m) show(m, e.clientX, e.clientY); }}
      onPointerOut={(e) => {
        const m = mark(e);
        if (m && !m.contains(e.relatedTarget as Node | null)) hide();
      }}
      onFocus={(e) => { const m = mark(e); if (m) show(m); }}
      onBlur={hide}
      onKeyDown={(e) => {
        if (e.key === "Escape") return hide();
        const svg = (e.target as Element).closest?.("svg[data-chart]");
        if (!svg || (e.key !== "ArrowLeft" && e.key !== "ArrowRight")) return;
        e.preventDefault();
        const marks = svg.querySelectorAll("[data-tip]");
        if (!marks.length) return;
        const i = Math.min(marks.length - 1, Math.max(0, Number(svg.getAttribute("data-i") ?? -1) + (e.key === "ArrowRight" ? 1 : -1)));
        svg.setAttribute("data-i", String(i));
        show(marks[i]);
      }}
    >
      {children}
      <div ref={tip} hidden aria-hidden="true" className="pointer-events-none fixed z-40 max-w-xs rounded-md border border-line bg-white px-3 py-1.5 text-sm text-ink shadow-md" />
    </div>
  );
}
