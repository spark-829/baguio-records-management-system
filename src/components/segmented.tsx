"use client";

/** A row of big buttons where exactly one is on (aria-pressed). Used for Language, Text size and High contrast. */
export function Segmented<V extends string>({
  label,
  options,
  value,
  onChange,
  pending = false,
  dark = false,
}: {
  label: string;
  options: { value: V; label: string; lang?: string }[];
  value: V;
  onChange: (v: V) => void;
  pending?: boolean;
  dark?: boolean;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={`inline-flex rounded-lg border-2 p-0.5 ${dark ? "border-white/60" : "border-brand-700"} ${pending ? "opacity-60" : ""}`}
    >
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            lang={o.lang === "fil" ? "fil" : o.lang ? "en" : undefined}
            aria-pressed={on}
            onClick={() => onChange(o.value)}
            className={`min-h-11 rounded-md px-3 text-sm font-semibold ${
              on ? (dark ? "bg-white text-brand-800" : "bg-brand-700 text-white") : dark ? "text-white hover:bg-white/10" : "text-brand-800 hover:bg-brand-50"
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
