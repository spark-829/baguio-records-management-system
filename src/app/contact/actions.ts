"use server";

import { createClient } from "@/lib/supabase/server";
import { validateContact, type ContactField } from "@/lib/contact-admin";

export type ContactState =
  | undefined
  | { status: "sent" }
  | { status: "limit"; values: Record<string, string> }
  | { status: "failed"; values: Record<string, string> }
  | { status: "invalid"; errors: Partial<Record<ContactField, string>>; values: Record<string, string> };

const field = (form: FormData, k: string) => {
  const v = form.get(k);
  return typeof v === "string" ? v : "";
};

/** Saves a message to the administrator. The database decides who is signed in and applies the limits. */
export async function sendAdminMessage(_prev: ContactState, form: FormData): Promise<ContactState> {
  const values = { name: field(form, "name"), replyTo: field(form, "replyTo"), topic: field(form, "topic"), message: field(form, "message") };
  // "signed" only chooses which fields to check here; the database decides for real.
  const signedIn = form.get("signed") === "1";
  const v = validateContact({ ...values, page: field(form, "page") }, signedIn);
  if (!v.ok) return { status: "invalid", errors: v.errors, values };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("rms_send_admin_message", {
    p_topic: v.value.topic,
    p_message: v.value.message,
    p_name: v.value.name,
    p_reply_to: v.value.replyTo,
    p_page: v.value.page,
  });
  if (error) {
    // Never log the message text.
    console.error("rms_send_admin_message failed:", error.code ?? "", error.message);
    return { status: "failed", values };
  }
  if (data === "sent") return { status: "sent" };
  if (data === "limit") return { status: "limit", values };
  return { status: "invalid", errors: { message: "Check the boxes and try again." }, values };
}
