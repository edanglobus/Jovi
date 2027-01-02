// A job as text to paste in a chat (B788): what someone needs to get there and call. No notes and no
// price, as a note on a customer is for the business only.
import { DEFAULT_LOCALE } from "./constants/locales";

export interface JobToCopy {
  jobType: string;
  number: number;
  /** UTC; null: now, so no time is said. */
  scheduledAt: string | null;
  timeZone: string;
  name: string | null | undefined;
  /** E.164, which every app that gets the text can call. */
  phone: string | null | undefined;
  address: string | null | undefined;
}

/** The whole date, never "Today": the text may be read tomorrow. AM/PM in both clocks: someone else reads it. */
function timeLine(at: string, timeZone: string): string {
  const parts = { weekday: "short", month: "short", day: "numeric", hour: "numeric" } as const;
  const format = new Intl.DateTimeFormat(DEFAULT_LOCALE, { ...parts, minute: "2-digit", timeZone });
  // Some engines put a narrow space before AM.
  return format.format(new Date(at)).replace(/\u202f/g, " ");
}

export function jobCopyText(job: JobToCopy): string {
  return [
    `${job.jobType} #${job.number}`,
    job.scheduledAt && timeLine(job.scheduledAt, job.timeZone),
    job.name,
    job.phone,
    job.address,
  ]
    .filter(Boolean)
    .join("\n");
}
