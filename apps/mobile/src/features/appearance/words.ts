import {
  type BackgroundChoice,
  type ClockChoice,
  type LookChoice,
  MASCOT_NAME,
} from "@jovi/shared";
import { t } from "../../i18n";
import { useLookChoice } from "./appearance-store";

export const lookWords: Record<LookChoice, string> = {
  light: t("appearance.look.light"),
  dark: t("appearance.look.dark"),
  device: t("appearance.look.device"),
};

export const backgroundWords: Record<BackgroundChoice, string> = {
  clean: t("appearance.background.clean"),
  street: t("appearance.background.street", { name: MASCOT_NAME }),
  road: t("appearance.background.road"),
  workshop: t("appearance.background.workshop"),
  town: t("appearance.background.town"),
  lights: t("appearance.background.lights"),
  kites: t("appearance.background.kites"),
  close: t("appearance.background.close", { name: MASCOT_NAME }),
  sky: t("appearance.background.sky"),
  sand: t("appearance.background.sand"),
  sage: t("appearance.background.sage"),
};

export const clockWords: Record<ClockChoice, string> = {
  "12": t("appearance.clock.12"),
  "24": t("appearance.clock.24"),
};

/** What the Appearance row of Me says is on now. */
export const useLookWord = (): string => lookWords[useLookChoice()];
