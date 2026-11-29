"use server";

import { revalidatePath } from "next/cache";
import { getProfile } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";

/** Marks a message to the administrator as handled (administrators only, checked in the database too). */
export async function markMessageHandled(form: FormData) {
  const me = await getProfile();
  if (me.role !== "admin") return;
  const id = Number(form.get("id"));
  if (!Number.isSafeInteger(id) || id <= 0) return;
  const supabase = await createClient();
  await supabase.rpc("rms_admin_message_done", { p_id: id });
  revalidatePath("/admin/messages");
}
