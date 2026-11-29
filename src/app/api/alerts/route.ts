import { NextResponse } from "next/server";
import { apiContext } from "@/lib/api";
import { parseAlerts } from "@/lib/alerts";
import { getPrefs } from "@/lib/prefs-server";

export const dynamic = "force-dynamic";

const NO_STORE = { "cache-control": "no-store" };

/** The bell: records sent to my office and not yet received, late open ones, and (by choice) ones due soon. */
export async function GET() {
  const ctx = await apiContext();
  if ("error" in ctx) {
    const res = ctx.error as NextResponse;
    res.headers.set("cache-control", "no-store");
    return res;
  }
  if (!ctx.me.office_id) return NextResponse.json(parseAlerts(null), { headers: NO_STORE });
  const p = await getPrefs(ctx.me.id);
  let { data, error } = await ctx.supabase.rpc("rms_my_alerts_v2", {
    p_limit: 8,
    p_due_days: p.dueDays,
    p_show_receive: p.alertKinds.receive,
    p_show_due: p.alertKinds.due,
  });
  // Deployed before 20261129000100: use the old bell.
  if (error?.code === "PGRST202") ({ data, error } = await ctx.supabase.rpc("rms_my_alerts", { p_limit: 8 }));
  if (error) return NextResponse.json({ error: "Could not load alerts" }, { status: 500, headers: NO_STORE });
  return NextResponse.json(parseAlerts(data), { headers: NO_STORE });
}
