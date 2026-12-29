import { Checkbox } from "@jovi/ui/web";
import { useSyncExternalStore } from "react";
import { t } from "../../../i18n";
import { getNewLookStore } from "../look-store";
import { hasNewLookChoice } from "../new-look";

/** "New look" in Settings > Appearance (B893), only while each person picks (ADR 0028). */
export function NewLookCard() {
  const { choice, pick, subscribe } = getNewLookStore();
  const isOn = useSyncExternalStore(subscribe, choice) === "on";
  if (!hasNewLookChoice()) return null;
  return (
    <section className="appearance-card">
      <Checkbox
        label={t("settings.appearance.newLook")}
        hint={t("settings.appearance.newLookLine")}
        checked={isOn}
        onCheckedChange={(on) => pick(on ? "on" : "off")}
      />
    </section>
  );
}
