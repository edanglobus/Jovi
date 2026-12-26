// What to know before the job (B369): the rows of the job page's "Know before you go" card. What
// is missing gives no row.
import {
  type Cents,
  type DateFormat,
  formatMoney,
  type JobWork,
  taxPercentText,
} from "@jovi/shared";
import type { IconName } from "@jovi/ui";
import { t } from "../../i18n";

export interface JobDetailRow {
  key: string;
  icon: IconName;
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

export function jobDetailRows(work: JobWork, zone: DateFormat): JobDetailRow[] {
  const { notes, quotedPriceCents } = work.job;
  const rows: JobDetailRow[] = [];
  if (notes) {
    const label = t(work.isOwnNote ? "techJob.know.ownNote" : "techJob.know.note");
    rows.push({ key: "note", icon: "message", label, value: notes });
  }
  for (const { key, label, value } of work.customFieldList) {
    // The prefix keeps a field called "note" or "price" apart from our own rows.
    rows.push({ key: `field.${key}`, icon: "briefcase", label, value: customFieldText(value) });
  }
  // 0 was told to the customer too, so only null shows no row.
  if (quotedPriceCents !== null) {
    rows.push({
      key: "price",
      icon: "wallet",
      label: t("techJob.know.price"),
      value: formatMoney(quotedPriceCents as Cents, zone.locale),
    });
  }
  if (work.job.taxBasisPoints) {
    rows.push({
      key: "tax",
      icon: "wallet",
      label: t("priced.tax"),
      value: t("ownerJob.taxOnTop", { rate: taxPercentText(work.job.taxBasisPoints) }),
    });
  }
  return rows;
}
