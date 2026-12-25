// The checks of the days off form (B624). The API decides; this only spares a round trip.
// Spec: agent-os/specs/2026-12-26-0100-team-notes-days-off
import { addTimeOff, uuidv7 } from "@jovi/shared";
import { t } from "../../i18n";
import { memberErrorText } from "./member";

export type DaysOffForm = { id: string; firstDay: string; lastDay: string };
export type DaysOffProblems = { firstDay?: string; lastDay?: string };

export const emptyDaysOff = (): DaysOffForm => ({ id: uuidv7(), firstDay: "", lastDay: "" });

/** One day off is the usual start: the last day follows the first until it is later. */
export const withFirstDay = (form: DaysOffForm, firstDay: string): DaysOffForm => ({
  ...form,
  id: uuidv7(),
  firstDay,
  lastDay: form.lastDay < firstDay ? firstDay : form.lastDay,
});

/** Other days are another save, so they get an id of their own. */
export const withLastDay = (form: DaysOffForm, lastDay: string): DaysOffForm => ({
  ...form,
  id: uuidv7(),
  lastDay,
});

export function daysOffProblems(form: DaysOffForm, userId: string): DaysOffProblems | null {
  if (form.firstDay === "") return { firstDay: t("team.daysOff.pick") };
  const isGood = addTimeOff.body.safeParse({ ...form, userId }).success;
  // The last day can't be picked before the first, so only the length is left.
  return isGood ? null : { lastDay: t("team.daysOff.long") };
}

export const daysOffErrorText = (code: string, name: string): string =>
  code === "time_off_overlaps" ? t("team.daysOff.overlap", { name }) : memberErrorText(code);
