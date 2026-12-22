// What to know before the job (B369): the rows of the job page's "Know before you go" card. What
// is missing gives no row.
import { type Cents, type DateFormat, formatMoney, type JobWork } from "@jovi/shared";
import { t } from "../../i18n";
import { whenText } from "./when";

export interface JobDetailRow {
  key: string;
  label: string;
  value: string;
}

/**
 * The page reads the job again each time it opens: right after Accept the held answer has no
 * custom fields (B367). The address and phone leave memory as soon as it closes (8.6).
 */
export const jobWorkReadOptions = { staleTime: 0, gcTime: 0 } as const;

/** Plain digits for a number: a car year is 2008, never 2,008. */
function customFieldText(value: JobWork["customFieldList"][number]["value"]): string {
  if (typeof value === "boolean") return value ? t("newJob.yes") : t("newJob.no");
  return String(value);
}

export function jobDetailRows(work: JobWork, zone: DateFormat, now: Date): JobDetailRow[] {
  const { scheduledAt, notes, quotedPriceCents } = work.job;
  const rows: JobDetailRow[] = [];
  if (scheduledAt !== null) {
    rows.push({
      key: "time",
      label: t("techJob.know.time"),
      value: whenText(scheduledAt, zone, now),
    });
  }
  if (notes) rows.push({ key: "note", label: t("techJob.know.note"), value: notes });
  for (const { key, label, value } of work.customFieldList) {
    // The prefix keeps a field called "time" or "note" apart from our own rows.
    rows.push({ key: `field.${key}`, label, value: customFieldText(value) });
  }
  // 0 was told to the customer too, so only null shows no row.
  if (quotedPriceCents !== null) {
    rows.push({
      key: "price",
      label: t("techJob.know.price"),
      value: formatMoney(quotedPriceCents as Cents, zone.locale),
    });
  }
  return rows;
}
