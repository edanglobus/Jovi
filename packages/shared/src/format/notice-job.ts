// Which job a notice is about, in a few words: the push on a locked phone and both apps' lists say the
// same. Never the customer, the street or an amount (B886).
// Spec: agent-os/specs/2026-12-27-2000-little-things
import type { ClientListedNotification, NotificationCategory } from "../contract/messaging";
import { formatDate, formatTime } from "./date";

export interface NoticeJob {
  jobType: string | null;
  area?: string | null;
  /** UTC; null: right away. */
  scheduledAt?: string | null;
  urgent?: boolean;
}

/** The job is over in these: when it was planned says nothing any more. */
const OVER: readonly string[] = [
  "job_closed",
  "fix_requested",
  "fix_answered",
  "invoice_email_failed",
] satisfies NotificationCategory[];

/** What a tech did: their name can lead the row, "Dana took the job". */
const NAMED = [
  "job_taken",
  "job_handed_back",
  "fix_requested",
  "job_closed",
  "job_stuck",
] as const satisfies NotificationCategory[];

/** Who did it, for the row's title; null: nobody to name, or the reader may not know who. */
export function namedNotice({
  category,
  job,
}: Pick<ClientListedNotification, "category" | "job">): {
  kind: (typeof NAMED)[number];
  name: string;
} | null {
  const kind = NAMED.find((one) => one === category);
  return kind && job?.techFirstName ? { kind, name: job.techFirstName } : null;
}

/** What a row of the list says about its job. An API before B886 sends no `job`: only the work. */
export function listedJobWords(
  { jobTitle, job, category }: Pick<ClientListedNotification, "jobTitle" | "job" | "category">,
  /** The business's time zone; null while it isn't known: then no time shows. */
  { timeZone, ...look }: { locale: string; timeZone: string | null; urgentWord: string },
): string[] {
  const zoned = { ...look, timeZone: timeZone ?? "UTC" };
  if (!job || OVER.includes(category)) {
    return noticeJobWords({ jobType: jobTitle, area: job?.area ?? null }, zoned);
  }
  const scheduledAt = timeZone === null ? null : job.scheduledAt;
  return noticeJobWords({ jobType: jobTitle, ...job, scheduledAt }, zoned);
}

/** ["Rekey", "Austin", "Dec 28, 4:00 PM", "Urgent"]; missing parts are skipped. */
export function noticeJobWords(
  { jobType, area, scheduledAt, urgent }: NoticeJob,
  look: { locale: string; timeZone: string; urgentWord: string },
): string[] {
  const when =
    scheduledAt &&
    `${formatDate(scheduledAt, { ...look, show: "monthDay" })}, ${formatTime(scheduledAt, look)}`;
  return [jobType, area, when, urgent ? look.urgentWord : null].filter(
    (part) => !!part,
  ) as string[];
}
