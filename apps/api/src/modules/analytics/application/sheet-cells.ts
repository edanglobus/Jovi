// Cell helpers shared by the Excel exports of this module (jobs list and per tech, one settlement, tech pay).
export const MONEY_FORMAT = "#,##0.00";
/** The name cell of a person erased from the business (B232); same word as the screens (B283). */
export const REMOVED_PERSON = "Removed person";
export const dollars = (cents: number) => cents / 100;

/** "yyyy-mm-dd HH:mm" in the business time zone. */
export function localTime(utc: string, timeZone: string): string {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(new Date(utc))
      .map((p) => [p.type, p.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}`;
}
