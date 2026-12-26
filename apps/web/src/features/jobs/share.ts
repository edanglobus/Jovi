// The open job's tech share (B296, design jobs-job-drawer-tech-share-row and -change): who sees
// it, the Price row, the change card's start pick and Save rule, and a failed save's words. The
// percent comes from the API's preview; the API checks and saves.
// Spec: agent-os/specs/2026-12-20-2011-web-tech-share-row, 2026-12-20-2130-web-price-range-row
import {
  type Cents,
  formatMoney,
  isGoneCode,
  type JobPercentPreview,
  type JobStatus,
  type TeamMember,
  taxPercentText,
} from "@jovi/shared";
import { t } from "../../i18n";
import { isNetworkFailure, percentBody, priceRangeText, type ShareChoice } from "../ui";

/** "8.25%", or "No tax" when someone said so; null: nobody set a rate. */
export function rateText(taxBasisPoints: number | null | undefined): string | null {
  if (taxBasisPoints == null) return null;
  return taxBasisPoints === 0 ? t("priced.noTax") : taxPercentText(taxBasisPoints);
}

/** A job whose percent may still change (B65): closed jobs keep the split they closed with. */
const OPEN_STATUSES: readonly JobStatus[] = ["new", "offered", "accepted", "on_the_way", "arrived"];

/** Display only: the API answers 403 without `team.manage`. */
export const showsShare = (status: JobStatus, actions: readonly string[]): boolean =>
  OPEN_STATUSES.includes(status) && actions.includes("team.manage");

/** The job type's range as the detail carries it (B310). */
export interface PriceRange {
  priceMinCents?: number | null;
  priceMaxCents?: number | null;
}

/**
 * The price of an open job: the quote "$150.00" as in its table row (B374), else the job type's
 * range "$180 to $420" when both ends are set (B310), else null: no price. Missing means none.
 */
export function priceText(quotedPriceCents: number | null, range: PriceRange = {}): string | null {
  if (quotedPriceCents !== null) return formatMoney(quotedPriceCents as Cents);
  const { priceMinCents: min, priceMaxCents: max } = range;
  return min == null || max == null ? null : priceRangeText(min, max);
}

/**
 * Only a 0% may be an owner's job: the preview answers 0% for an owner (B641) and for a tech set to
 * 0%, so the team says which. Other jobs ask nothing more.
 */
export const mayBeOwners = (
  preview: JobPercentPreview | undefined,
  techId: string | null,
): boolean => preview?.percent === 0 && techId !== null;

/** An owner of this business has the job: no split, whatever percent is saved. */
export const isOwners = (team: readonly TeamMember[], techId: string | null): boolean =>
  team.some((member) => member.userId === techId && member.roleKey === "owner");

/** The saved value as a pick: Change opens on it. */
export const startChoice = (preview: JobPercentPreview): ShareChoice =>
  preview.jobPercent === null
    ? { kind: "default" }
    : { kind: "custom", percent: preview.jobPercent };

/** Custom picked from the default starts at what the job follows now. */
export const customChoice = (preview: JobPercentPreview): ShareChoice => ({
  kind: "custom",
  percent: preview.jobPercent ?? preview.followPercent,
});

/** Save share is on only for a pick other than the saved one. */
export const shareChanged = (preview: JobPercentPreview, choice: ShareChoice): boolean =>
  percentBody(choice) !== preview.jobPercent;

/** A failed save: closed or gone end the change (`ends`), else the pick stays for Save again. */
export function shareFailure(code: string | null): { ends: boolean; text: string } {
  if (code === "illegal_status_change") return { ends: true, text: t("jobs.share.closed") };
  if (isGoneCode(code)) return { ends: true, text: t("jobs.share.gone") };
  if (isNetworkFailure(code)) return { ends: false, text: t("jobs.share.offline") };
  return { ends: false, text: t("jobs.share.failed") };
}
