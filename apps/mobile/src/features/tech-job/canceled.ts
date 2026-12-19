// The tech's own job the owner canceled (B244, design Job / Canceled by owner / Default). The
// API decides what is canceled and what shows; this only words it. No customer details (8.6).
import {
  type ApiResult,
  type CanceledJob,
  type DateFormat,
  formatDate,
  formatTime,
} from "@jovi/shared";
import { t } from "../../i18n";

export interface CanceledViewModel {
  header: string;
  title: string;
  meta: string;
  by: string;
  detail: string;
  rows: { label: string; value: string }[];
}

/** The day of a time in the zone, as YYYY-MM-DD, to tell the phone's today. */
const dayOf = (at: string | Date, timeZone: string): string =>
  new Intl.DateTimeFormat("en-CA", { timeZone, dateStyle: "short" }).format(
    typeof at === "string" ? new Date(at) : at,
  );

/** Plain spaces: ICU's narrow no-break space before AM differs by phone. */
const dateAndTime = (at: string, zone: DateFormat): string =>
  formatDate(at, { ...zone, show: "dateTime" }).replace(/\s/g, " ");

const onToday = (at: string, zone: DateFormat, now: Date): boolean =>
  dayOf(at, zone.timeZone) === dayOf(now, zone.timeZone);

/** The reason as written, with a period unless it already ends a sentence. */
const sentence = (reason: string): string => (/[.!?]$/.test(reason) ? reason : `${reason}.`);

export function canceledView(job: CanceledJob, zone: DateFormat, now: Date): CanceledViewModel {
  const when = onToday(job.start, zone, now)
    ? t("techJob.canceled.today", { time: formatTime(job.start, zone) })
    : dateAndTime(job.start, zone);
  const time = onToday(job.canceledAt, zone, now)
    ? formatTime(job.canceledAt, zone)
    : dateAndTime(job.canceledAt, zone);
  return {
    header: t("techJob.canceled.header", { number: job.number, business: job.businessName }),
    title: t("techJob.canceled.title"),
    meta: t("techJob.canceled.meta", { jobType: job.jobType.name, when }),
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
  work: { ok: true } | { ok: false; error: { code: string } } | null,
  businessId: string,
  jobId: string,
): { businessId: string; jobId: string } | null {
  return work && !work.ok && work.error.code === "not_found" ? { businessId, jobId } : null;
}

export type CanceledOutcome = { kind: "canceled"; job: CanceledJob } | { kind: "gone" };

/** A 404 or any failure of the canceled call shows the old "no longer yours" message. */
export function canceledOutcome(
  result: ApiResult<{ canceledJob: CanceledJob }> | Extract<ApiResult<unknown>, { ok: false }>,
): CanceledOutcome {
  return result.ok ? { kind: "canceled", job: result.value.canceledJob } : { kind: "gone" };
}
