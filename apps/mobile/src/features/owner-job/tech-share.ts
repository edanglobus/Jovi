// Tech share sheet (B187, design S.5 owner-job-tech-share-sheet): Business default or a whole
// percent for this job only. The money card is the API's preview; this words it and sends
// setJobPercent. Spec: agent-os/specs/2026-12-19-0335-job-percent-screens
import {
  type ApiResult,
  type CallInput,
  type Cents,
  formatMoney,
  type JobPercent,
  type JobPercentPreview,
  setJobPercent,
} from "@jovi/shared";
import { t } from "../../i18n";
import { techShareLine } from "./owner-job";

const LOCALE = "en-US";
const MIN_PERCENT = 0;
const MAX_PERCENT = 100;

/** default: no job percent, the close follows the job type, the tech or the business default. */
export type SharePick = { kind: "default" } | { kind: "custom"; percent: number };

/** The saved value as a pick: the sheet opens on it. */
export const startPick = (preview: JobPercentPreview): SharePick =>
  preview.jobPercent === null
    ? { kind: "default" }
    : { kind: "custom", percent: preview.jobPercent };

/** The stepper: one percent at a time, never below 0 or above 100. */
export function stepPick(pick: SharePick, step: 1 | -1): SharePick {
  if (pick.kind === "default") return pick;
  return {
    kind: "custom",
    percent: Math.min(MAX_PERCENT, Math.max(MIN_PERCENT, pick.percent + step)),
  };
}

/** What setJobPercent saves for a pick. */
const savedValue = (pick: SharePick): number | null =>
  pick.kind === "default" ? null : pick.percent;

/** The percent the preview splits with for a pick. */
export const askedPercent = (pick: SharePick, followPercent: number): number =>
  pick.kind === "default" ? followPercent : pick.percent;

const money = (cents: number) => formatMoney(cents as Cents, LOCALE);
const wholeMoney = (cents: number) =>
  formatMoney(cents as Cents, LOCALE, "USD", { trimZeroCents: true });

export interface MoneyLine {
  label: string;
  amount: string;
}

export interface TechShareSheet {
  title: string;
  body: string;
  defaultChoice: { label: string; detail: string; picked: boolean };
  customChoice: {
    label: string;
    hint: string;
    picked: boolean;
    percent: number;
    less: string;
    more: string;
  };
  /** null without a quoted price. */
  money: { lines: MoneyLine[] } | null;
  save: { label: string; on: boolean };
}

function moneyCard(preview: JobPercentPreview): TechShareSheet["money"] {
  const { split, quotedPriceCents } = preview;
  if (split === null || quotedPriceCents === null) return null;
  const price = wholeMoney(quotedPriceCents);
  return {
    lines: [
      {
        label:
          preview.partsCents > 0
            ? t("ownerJob.share.jobLessParts", { price, parts: wholeMoney(preview.partsCents) })
            : t("ownerJob.share.job", { price }),
        amount: money(split.netCents),
      },
      {
        label:
          preview.techName === null
            ? t("ownerJob.share.anyTechGets", { percent: preview.percent })
            : t("ownerJob.share.techGets", { name: preview.techName, percent: preview.percent }),
        amount: money(split.techCutCents),
      },
      { label: t("ownerJob.share.businessKeeps"), amount: money(split.businessKeepsCents) },
    ],
  };
}

/** The sheet for a pick, with the API's preview of that pick. */
export function techShareSheet(preview: JobPercentPreview, pick: SharePick): TechShareSheet {
  const follow = preview.followPercent;
  return {
    title: t("ownerJob.share.title"),
    body: t("ownerJob.share.body"),
    defaultChoice: {
      label: t("ownerJob.share.default"),
      detail:
        preview.techName === null
          ? t("ownerJob.share.defaultPercent", { percent: follow })
          : t("ownerJob.share.defaultFor", { percent: follow, name: preview.techName }),
      picked: pick.kind === "default",
    },
    customChoice: {
      label: t("ownerJob.share.custom"),
      hint: t("ownerJob.share.customHint"),
      picked: pick.kind === "custom",
      percent: pick.kind === "custom" ? pick.percent : (preview.jobPercent ?? follow),
      less: t("ownerJob.share.less"),
      more: t("ownerJob.share.more"),
    },
    money: moneyCard(preview),
    save: { label: t("ownerJob.share.save"), on: savedValue(pick) !== preview.jobPercent },
  };
}

type Call = (
  route: typeof setJobPercent,
  input: CallInput<typeof setJobPercent>,
) => Promise<ApiResult<{ percent: JobPercent }>>;

export type SaveOutcome =
  | { kind: "saved"; closes: true; row: string }
  /** leaves: Owner job goes back to the Jobs list; a closed job has nothing left to change. */
  | { kind: "closed"; closes: true; leaves: true; text: string }
  | { kind: "offline" | "failed"; closes: false; pick: SharePick; text: string };

/**
 * Sends the pick. Saved: the reads reload and the sheet closes with the new row. 409: the job
 * closed meanwhile, so the reads reload and the owner goes back to the Jobs list. Offline or
 * another failure: the pick stays to send again. `reload` reads Owner job and the Jobs list again.
 */
export async function saveShare(deps: {
  call: Call;
  businessId: string;
  jobId: string;
  pick: SharePick;
  followPercent: number;
  reload: () => Promise<void>;
}): Promise<SaveOutcome> {
  const answer = await deps.call(setJobPercent, {
    params: { jobId: deps.jobId },
    body: { businessId: deps.businessId, jobPercent: savedValue(deps.pick) },
  });
  if (answer.ok) {
    await deps.reload();
    return {
      kind: "saved",
      closes: true,
      row: techShareLine(answer.value.percent.jobPercent, deps.followPercent),
    };
  }
  if (answer.error.code === "illegal_status_change") {
    await deps.reload();
    return { kind: "closed", closes: true, leaves: true, text: t("ownerJob.share.closed") };
  }
  const offline = answer.error.code === "service_unavailable";
  return {
    kind: offline ? "offline" : "failed",
    closes: false,
    pick: deps.pick,
    text: offline ? t("ownerJob.share.offline") : t("ownerJob.share.failed"),
  };
}
