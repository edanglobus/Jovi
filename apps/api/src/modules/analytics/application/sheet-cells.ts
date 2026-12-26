// Cell helpers shared by the Excel exports of this module (jobs list and per tech, one settlement, tech pay).
import type { SheetCell } from "./ports";

export const MONEY_FORMAT = "#,##0.00";
/** The name cell of a person erased from the business (B232); same word as the screens (B283). */
export const REMOVED_PERSON = "Removed person";
export const dollars = (cents: number) => cents / 100;

/** Money before tax and the tax on top (B721). A database from before B721 leaves the tax out. */
interface Taxed {
  amountCents: number | null;
  taxCents?: number | null | undefined;
}

export const hasTax = (lines: readonly Pick<Taxed, "taxCents">[]) =>
  lines.some((line) => (line.taxCents ?? 0) > 0);

/** The Tax and Total columns, right after Amount. Nothing when `shown` is false: no job in the file has tax. */
export function taxColumns(shown: boolean) {
  return {
    columns: shown ? ["Tax", "Total"] : [],
    cells: ({ amountCents, taxCents }: Taxed): SheetCell[] => {
      if (!shown) return [];
      if (amountCents === null) return [null, null];
      const tax = taxCents ?? 0;
      return [dollars(tax), dollars(amountCents + tax)];
    },
    formats: shown ? { Tax: MONEY_FORMAT, Total: MONEY_FORMAT } : {},
  };
}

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
