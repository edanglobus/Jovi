// A job's length in words: the Length chips (B143, design N.1 and E.1) and the long form the
// overlap dialog uses. Spec: agent-os/specs/2026-12-19-0530-per-job-length
import { t } from "../../i18n";

/** The Length chips in minutes; Other (null) holds any other length. */
export const lengthChoices = [60, 90, 120, 180] as const;

export interface LengthChip {
  /** null: Other. */
  minutes: number | null;
  label: string;
  selected: boolean;
}

/** "1 h", "1 h 30 min", "45 min": the short words on a chip. */
export function lengthChipText(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return t("newJob.length.chipMinutes", { minutes: rest });
  if (rest === 0) return t("newJob.length.chipHours", { hours });
  return t("newJob.length.chipHoursMinutes", { hours, minutes: rest });
}

/** The chip equal to the shown length is selected; a length on no chip shows on Other. */
export function lengthChipsFor(shown: number): LengthChip[] {
  const onChip = (lengthChoices as readonly number[]).includes(shown);
  return [
    ...lengthChoices.map((minutes) => ({
      minutes,
      label: lengthChipText(minutes),
      selected: minutes === shown,
    })),
    {
      minutes: null,
      label: onChip
        ? t("newJob.length.other")
        : t("newJob.length.otherWith", { length: lengthChipText(shown) }),
      selected: !onChip,
    },
  ];
}

/** "1 hour", "2 hours", "45 min", "1 hr 30 min". */
export function lengthText(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return t("newJob.length.minutes", { minutes: rest });
  if (rest > 0) return t("newJob.length.hoursMinutes", { hours, minutes: rest });
  return t(hours === 1 ? "newJob.length.hours" : "newJob.length.hoursMany", { hours });
}
