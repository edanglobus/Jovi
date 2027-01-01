// The words of "When does it start?" (design/v4/servlex-look picture 09): who is free at each hour.
import { type Calendar, DEFAULT_LOCALE, dateTimeFormat, type FreeHour } from "@jovi/shared";
import { t } from "../../i18n";

/** More names don't fit under an hour. */
const MOST_NAMES = 2;

/** Under the title: the day, and what the names are. An owner who works alone has no names. */
export function hourSheetLine(day: string, calendar: Calendar | undefined): string {
  const words = dateTimeFormat(DEFAULT_LOCALE, {
    weekday: "long",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${day}T00:00:00Z`));
  return (calendar?.techs.length ?? 0) > 1 ? t("ownerJob.hours.line", { day: words }) : words;
}

/** Under an hour; `line` is a space until the day is read, so the tiles keep their size. */
export function whoIsFree(
  { free, isEveryone }: Pick<FreeHour, "free" | "isEveryone">,
  techs: number,
): { line: string; isWarning?: boolean } {
  if (!free) return { line: " " };
  if (free.length === 0) {
    return {
      line: t(techs > 1 ? "ownerJob.hours.nobody" : "ownerJob.hours.busy"),
      isWarning: true,
    };
  }
  if (techs <= 1) return { line: t("ownerJob.hours.free") };
  if (isEveryone) return { line: t("ownerJob.hours.everyone") };
  if (free.length > MOST_NAMES) return { line: t("ownerJob.hours.count", { count: free.length }) };
  return { line: free.join(", ") };
}
