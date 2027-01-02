// The Clock card of Settings > Appearance (B1040).
import { CLOCK_CHOICES } from "@jovi/shared";
import { PictureChoices } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { getClockStore, useClockChoice } from "../clock-store";
import { ChoiceCard } from "./ChoiceCard";

/** The same time in both, so the difference is all there is to see. */
const SAMPLES = { "12": ["2:30", "PM"], "24": ["14:30"] } as const;

export function ClockCard() {
  return (
    <ChoiceCard title={t("settings.appearance.clock")} line={t("settings.appearance.clockLine")}>
      <PictureChoices
        label={t("settings.appearance.clock")}
        choices={CLOCK_CHOICES.map((value) => ({
          value,
          label: t(`settings.appearance.clock.${value}`),
          picture: <ClockPicture parts={SAMPLES[value]} />,
        }))}
        picked={useClockChoice()}
        onPick={getClockStore().pick}
      />
    </ChoiceCard>
  );
}

function ClockPicture({ parts: [time, half] }: { parts: readonly [string, string?] }) {
  return (
    <span className="clock-picture">
      <b>{time}</b>
      {half}
    </span>
  );
}
