/**
 * Which main-menu link is the current page. "/" matches only itself; "/records" skips "/records/new", which has its own link.
 * `match` lists other path prefixes that also make this link current (pages shown as tabs inside its section).
 */
export function isActive(path: string, href: string, match: string[] = []) {
  if (match.some((m) => path === m || path.startsWith(m + "/"))) return true;
  if (href === "/") return path === "/";
  if (href === "/records") return path.startsWith("/records") && !path.startsWith("/records/new");
  return path === href || path.startsWith(href + "/");
}

/** Most links that fit beside the logo in the header bar at 1280px. More than this and the links live in the Menu sheet at every width. */
export const INLINE_NAV_MAX = 6;

/** True when the main links can sit inline in the header (a list of 0 also counts: nothing to fold away). */
export function inlineNav(count: number): boolean {
  return count <= INLINE_NAV_MAX;
}

export type NavLink = { href: string; label: string; match?: string[] };

/** Administrator header links (English; the layout wraps labels in t()). Related pages are tabs inside each section. */
export const ADMIN_NAV: NavLink[] = [
  { href: "/", label: "Dashboard", match: ["/admin/analytics", "/map"] },
  { href: "/admin/users", label: "People", match: ["/admin/offices", "/admin/messages"] },
  { href: "/admin/audit", label: "Logs", match: ["/admin/access"] },
  { href: "/records", label: "Records", match: ["/admin/bin"] },
  { href: "/admin/settings", label: "Settings" },
];
