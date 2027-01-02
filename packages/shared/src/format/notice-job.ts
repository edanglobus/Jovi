// Which job a notice is about, in a few words: the push on a locked phone and both apps' lists say the
// same. Never the customer, the street or an amount (B886).
// Spec: agent-os/specs/2026-12-27-2000-little-things
import type { ClientListedNotification, NotificationCategory } from "../contract/messaging";
import { formatDate, formatTime } from "./date";
import { inLine } from "./in-line";
import { type DayWords, jobWhen } from "./job-when";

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

/** A new job or an offer in the new look (B1016): the work for the title, "Job offer: rekey", and when it is for the line.
 * Null: any other notice, or a job the reader may not see. */
export function workNotice(
  { category, jobChange, jobTitle, job }: ListedWork,
  look: {
    now: Date;
    locale: string;
    /** As in `listedJobWords`. */
    timeZone: string | null;
    words: DayWords & { asSoon: string };
  },
): { kind: "offer" | "job"; work: string; when: string | null } | null {
  const isOffer = category === "job_offer";
  if (!jobTitle || !(isOffer || jobChange === "assigned")) return null;
  const { timeZone, words } = look;
  const whenOf = ({ scheduledAt }: NonNullable<typeof job>) => {
    if (!scheduledAt) return words.asSoon;
    return timeZone === null ? null : jobWhen(scheduledAt, { ...look, timeZone });
  };
  return {
    kind: isOffer ? "offer" : "job",
    work: inLine(jobTitle),
    when: job ? whenOf(job) : null,
  };
}

type ListedWork = Pick<ClientListedNotification, "category" | "jobChange" | "jobTitle" | "job">;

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
