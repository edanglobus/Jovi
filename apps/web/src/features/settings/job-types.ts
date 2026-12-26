// Settings, Job types (B475) in words: what a row says. The checks and the save are shared
// (`@jovi/shared`). The share is money: "Business default" only when the API said there is no own share.
import type { JobTypePercent } from "@jovi/shared";
import { t } from "../../i18n";

/** `percent` of the default is undefined while only that number is missing. */
export type Share =
  | { kind: "own"; percent: number }
  | { kind: "default"; percent: number | undefined }
  | { kind: "loading" }
  | { kind: "failed" };

/** A type with no line in `percents` (a failed read, or a newer list) is never the default. */
export function shareOfType(
  id: string,
  percents: readonly JobTypePercent[] | undefined,
  isReading: boolean,
  defaultPercent: number | undefined,
): Share {
  const line = percents?.find((one) => one.jobTypeId === id);
  if (!line) return { kind: isReading ? "loading" : "failed" };
  return line.techPercent === null
    ? { kind: "default", percent: defaultPercent }
    : { kind: "own", percent: line.techPercent };
}

/** A row's share as a big and a small line. */
export function shareText(share: Share): { top: string; bottom?: string } {
  if (share.kind === "loading") return { top: t("settings.jobTypes.shareLoading") };
  if (share.kind === "failed") return { top: t("settings.jobTypes.shareFailed") };
  const kind = t(`settings.jobTypes.${share.kind}`);
  if (share.percent === undefined) return { top: kind };
  return { top: t("settings.jobTypes.percent", { percent: share.percent }), bottom: kind };
}

/** The same on one line, for a card with no column title. */
export function cardShareText(share: Share): string {
  const { top, bottom } = shareText(share);
  return bottom === undefined
    ? t("settings.jobTypes.cardShareOnly", { kind: top })
    : t("settings.jobTypes.cardShare", { share: top, kind: bottom });
}
