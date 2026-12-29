import { putOnHome } from "@/lib/preferences/home";
import { readPreferences, setPreferences } from "@/lib/preferences/store";
import { SETTING_FIELDS } from "@/modules/mind/lib/ai/ask/setting-fields";
import type { NewOffer } from "@/modules/mind/lib/ai/ask/offers";

/** Settings live in the browser and follow from there to the account, so these are changed here and not by the server. */
export function changeSetting(o: NewOffer) {
  if (o.action === "setting") {
    const [section, field] = SETTING_FIELDS[o.setting];
    setPreferences(section, { [field]: o.value });
  }
  if (o.action === "section") setPreferences("home", putOnHome(readPreferences().home, o.section, o.shown));
}
