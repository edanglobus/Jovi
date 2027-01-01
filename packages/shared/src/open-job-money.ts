// The Money tab of a job that is not closed, in both apps (B902, B905): the price told, what comes off it, and
// what would be left. Every number is the API's preview.
// Spec: agent-os/specs/2026-12-28-1400-servlex-look (The job page)
import type { JobPercentPreview } from "./contract/jobs";
import { dayMoneyText } from "./day-card";
import { firstNameOf } from "./first-name";
import type { JobPageT } from "./job-page";
import { type Cents, formatMoney } from "./money";

const money = (cents: number) => formatMoney(cents as Cents);

export interface OpenMoneyRow {
  key: string;
  label: string;
  value: string;
  isTotal?: boolean;
}

/** The row of the tech's share, where Change stands. */
export const TECH_SHARE_ROW = "techShare";

/** Who has the job: a tech, or no one yet; an owner, whose price is all the business's; not known yet. */
export type MoneyHolder = "asking" | "owner" | "tech";

function keeps({ techName, percent, jobPercent }: JobPercentPreview, t: JobPageT): string {
  const name = firstNameOf(techName);
  const isOnly = jobPercent !== null;
  if (!name) return t(isOnly ? "jobPage.techKeepsOnly" : "jobPage.techKeeps", { percent });
  return t(isOnly ? "jobPage.keepsOnly" : "jobPage.keeps", { name, percent });
}

/** The split as the API previews it. An owner's own job has none: all of it is the business's. */
export function openJobMoney(
  {
    quotedPriceCents: price,
    tax,
    share,
    holder,
  }: {
    quotedPriceCents: number | null;
    /** In each app's own words; null: nobody set one. */
    tax: OpenMoneyRow | null;
    /** Null: not theirs to see, or not read. */
    share: JobPercentPreview | null;
    holder: MoneyHolder;
  },
  t: JobPageT,
): { rows: OpenMoneyRow[]; note: string | null } {
  // Over the split the price has its cents too: the column adds up.
  const told: OpenMoneyRow[] = [
    {
      key: "price",
      label: t("jobPage.price"),
      value:
        price === null ? t("jobPage.noPrice") : share?.split ? money(price) : dayMoneyText(price),
    },
    ...(tax ? [tax] : []),
  ];
  if (holder === "asking" || (holder !== "owner" && share === null))
    return { rows: told, note: null };
  if (holder === "owner" || share === null) {
    const yours = { key: "yours", label: t("jobPage.toBusiness"), isTotal: true };
    const rows = price === null ? told : [...told, { ...yours, value: money(price) }];
    return { rows, note: null };
  }
  const { split, partsCents } = share;
  // From zero, so that nothing off is "$0.00" and not "-$0.00".
  const keepsRow = {
    key: TECH_SHARE_ROW,
    label: keeps(share, t),
    value: split ? money(0 - split.techCutCents) : "",
  };
  if (!split) return { rows: [...told, keepsRow], note: t("jobPage.shareLater") };
  const parts = { key: "parts", label: t("jobPage.partsCost"), value: money(-partsCents) };
  return {
    rows: [
      ...told,
      ...(partsCents > 0 ? [parts] : []),
      keepsRow,
      {
        key: "yours",
        label: t("jobPage.yourShareWould"),
        value: money(split.businessKeepsCents),
        isTotal: true,
      },
    ],
    note: null,
  };
}
