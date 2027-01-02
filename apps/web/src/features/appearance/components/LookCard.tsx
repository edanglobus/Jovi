// The Look card of Settings > Appearance (B672).
import { PictureChoices } from "@jovi/ui/web";
import { useSyncExternalStore } from "react";
import { t } from "../../../i18n";
import { getLookStore } from "../look-store";
import { ChoiceCard } from "./ChoiceCard";
import { LookPicture } from "./LookPicture";

export function LookCard() {
  const { choice, pick, subscribe } = getLookStore();
  const choices = [
    { value: "light", label: t("settings.appearance.look.light"), looks: ["light"] },
    { value: "dark", label: t("settings.appearance.look.dark"), looks: ["dark"] },
    { value: "device", label: t("settings.appearance.look.device"), looks: ["light", "dark"] },
  ] as const;
  return (
    <ChoiceCard title={t("settings.appearance.look")} line={t("settings.appearance.lookLine")}>
      <PictureChoices
        label={t("settings.appearance.look")}
        choices={choices.map(({ looks, ...one }) => ({
          ...one,
          picture: <LookPicture looks={looks} />,
        }))}
        picked={useSyncExternalStore(subscribe, choice)}
        onPick={pick}
      />
    </ChoiceCard>
  );
}
