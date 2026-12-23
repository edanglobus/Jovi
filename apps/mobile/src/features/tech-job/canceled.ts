// The tech's own job the owner canceled (B244, design Job / Canceled by owner / Default). The
// API decides what is canceled and what shows; this only words it. No customer details (8.6).
import { type ApiResult, type CanceledJob, type DateFormat, formatTime } from "@jovi/shared";
import { t } from "../../i18n";
import { dateAndTime, onToday, whenText } from "./when";

export interface CanceledViewModel {
  header: string;
  title: string;
  meta: string;
  by: string;
  detail: string;
  rows: { label: string; value: string }[];
}

/** The reason as written, with a period unless it already ends a sentence. */
const sentence = (reason: string): string => (/[.!?]$/.test(reason) ? reason : `${reason}.`);

export function canceledView(job: CanceledJob, zone: DateFormat, now: Date): CanceledViewModel {
  const time = onToday(job.canceledAt, zone, now)
    ? formatTime(job.canceledAt, zone)
    : dateAndTime(job.canceledAt, zone);
  return {
    header: t("techJob.canceled.header", { number: job.number, business: job.businessName }),
    title: t("techJob.canceled.title"),
    meta: t("techJob.canceled.meta", {
      jobType: job.jobType.name,
      when: whenText(job.start, zone, now),
    }),
    by: t("techJob.canceled.by", { business: job.businessName }),
    detail:
      job.reason === null
        ? time
        : t("techJob.canceled.reason", { time, reason: sentence(job.reason) }),
    rows: [
      { label: t("techJob.canceled.money"), value: t("techJob.canceled.noMoney") },
      { label: t("techJob.canceled.schedule"), value: t("techJob.canceled.removed") },
      { label: t("techJob.canceled.customer"), value: t("techJob.canceled.hidden") },
    ],
  };
}

/** Only a not_found work call may be a canceled job; a 403 keeps the old message. */
export function askCanceled(
  errorCode: string | null,
  businessId: string,
  jobId: string,
): { businessId: string; jobId: string } | null {
  return errorCode === "not_found" ? { businessId, jobId } : null;
}

export type CanceledOutcome = { kind: "canceled"; job: CanceledJob } | { kind: "gone" };

/** A 404 or any failure of the canceled call shows the old "no longer yours" message. */
export function canceledOutcome(result: ApiResult<{ canceledJob: CanceledJob }>): CanceledOutcome {
  return result.ok ? { kind: "canceled", job: result.value.canceledJob } : { kind: "gone" };
}
