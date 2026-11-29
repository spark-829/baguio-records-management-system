import { TabNav } from "@/components/tab-nav";

/** Tabs between the analytics pages (administrator only): record flow and the barangay map. */
export function AnalyticsTabs({ current, t }: { current: "flow" | "map"; t: (s: string) => string }) {
  return (
    <TabNav
      label={t("Analytics pages")}
      items={[
        { href: "/admin/analytics", label: t("Record flow"), current: current === "flow" },
        { href: "/admin/analytics/map", label: t("Barangay map"), current: current === "map" },
      ]}
    />
  );
}
