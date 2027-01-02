// The Background card of Settings > Appearance (B673).
import { BACKGROUND_GROUPS, MASCOT_NAME } from "@jovi/shared";
import { PictureChoices } from "@jovi/ui/web";
import { useSyncExternalStore } from "react";
import { t } from "../../../i18n";
import { getBackgroundStore, getLookStore } from "../look-store";
import { BackgroundPicture } from "./BackgroundPicture";
import { ChoiceCard } from "./ChoiceCard";

export function BackgroundCard() {
  const { choice, pick, subscribe } = getBackgroundStore();
  const lookStore = getLookStore();
  const look = useSyncExternalStore(lookStore.subscribe, lookStore.look);
  const labels = {
    clean: t("settings.appearance.background.clean"),
    street: t("settings.appearance.background.street", { name: MASCOT_NAME }),
    road: t("settings.appearance.background.road"),
    workshop: t("settings.appearance.background.workshop"),
    town: t("settings.appearance.background.town"),
    lights: t("settings.appearance.background.lights"),
    kites: t("settings.appearance.background.kites"),
    close: t("settings.appearance.background.close", { name: MASCOT_NAME }),
    sky: t("settings.appearance.background.sky"),
    sand: t("settings.appearance.background.sand"),
    sage: t("settings.appearance.background.sage"),
  };
  return (
    <ChoiceCard
      title={t("settings.appearance.background")}
      line={t("settings.appearance.backgroundLine")}
    >
      <PictureChoices
        label={t("settings.appearance.background")}
        groups={BACKGROUND_GROUPS.map(({ group, choices }) => ({
          title: t(`settings.appearance.backgrounds.${group}`),
          choices: choices.map((value) => ({
            value,
            label: labels[value],
            picture: <BackgroundPicture look={look} background={value} />,
          })),
        }))}
        picked={useSyncExternalStore(subscribe, choice)}
        onPick={pick}
      />
    </ChoiceCard>
  );
}
