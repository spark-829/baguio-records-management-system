import { redirect } from "next/navigation";
import { getProfile } from "@/lib/session";
import { hasCalendar } from "@/lib/role-scope";

/** Old address: the barangay map now lives in System analytics (administrator only); everyone else goes to their Calendar or home. */
export default async function OldMapPage() {
  const me = await getProfile();
  if (me.role === "admin") redirect("/admin/analytics/map");
  redirect(hasCalendar(me) ? "/calendar" : "/");
}
