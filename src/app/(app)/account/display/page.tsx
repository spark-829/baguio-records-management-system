import { getT, pageTitle } from "@/lib/i18n/server";
import { getDisplay } from "@/lib/prefs-server";
import { DisplayControls } from "@/components/display-controls";
import { SectionTop } from "../section-top";

export const generateMetadata = pageTitle("Display");

export default async function DisplayPage() {
  const [{ t }, display] = await Promise.all([getT(), getDisplay()]);
  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <SectionTop title={t("Display")} intro={t("These apply straight away and are kept on this computer or phone.")} />
      </div>
      <DisplayControls text={display.text} contrast={display.contrast} hints />
    </div>
  );
}
