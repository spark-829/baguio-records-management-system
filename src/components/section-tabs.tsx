import { TabNav } from "@/components/tab-nav";

type Tr = (s: string) => string;

/** Tab rows inside the admin header sections (URL holds state). Placed above the page h1. */
export function DashboardTabs({ current, t }: { current: "overview" | "flow" | "map"; t: Tr }) {
  return (
    <TabNav
      label={t("Dashboard pages")}
      items={[
        { href: "/", label: t("Overview"), current: current === "overview" },
        { href: "/admin/analytics", label: t("Record flow"), current: current === "flow" },
        { href: "/admin/analytics/map", label: t("Barangay map"), current: current === "map" },
      ]}
    />
  );
}

export function PeopleTabs({ current, t }: { current: "users" | "offices" | "messages"; t: Tr }) {
  return (
    <TabNav
      label={t("People pages")}
      items={[
        { href: "/admin/users", label: t("Users"), current: current === "users" },
        { href: "/admin/offices", label: t("Offices"), current: current === "offices" },
        { href: "/admin/messages", label: t("Messages"), current: current === "messages" },
      ]}
    />
  );
}

export function LogsTabs({ current, t }: { current: "audit" | "access"; t: Tr }) {
  return (
    <TabNav
      label={t("Log pages")}
      items={[
        { href: "/admin/audit", label: t("Audit log"), current: current === "audit" },
        { href: "/admin/access", label: t("Access history"), current: current === "access" },
      ]}
    />
  );
}
