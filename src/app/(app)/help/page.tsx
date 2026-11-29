import { redirect } from "next/navigation";

/** Help moved into My account (account menu > Help). Old links and bookmarks land there. */
export default function OldHelpPage() {
  redirect("/account/help");
}
