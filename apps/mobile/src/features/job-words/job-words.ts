// The words of a job, the same on Jobs and Today (B505, B352).
import {
  addDays,
  type BoardJob,
  type Cents,
  DEFAULT_LOCALE,
  firstNameOf,
  formatDate,
  formatDay,
  formatMoney,
  formatTime,
  type JobListItem,
  lateNote,
  minutesSince,
  spanOf,
} from "@jovi/shared";
import { t } from "../../i18n";

/** "Call Grace", of a job's customer in a list. */
export const callLabel = (customerName: string | null | undefined): string => {
  const name = firstNameOf(customerName);
  return name ? t("day.callName", { name }) : t("day.callCustomer");
};

/** "Call Dana", of the tech who has a job. */
export const callTechLabel = ({ techName }: { techName: string | null }): string => {
  const name = firstNameOf(techName);
  return name ? t("jobPage.call", { name }) : t("jobPage.callTech");
};

export const commas = (parts: readonly (string | null)[]): string =>
  parts.filter((part) => part !== null).join(", ");

/** "Dec 21" in the business's zone. */
export const dayText = (at: string, timeZone: string): string =>
  formatDate(at, { locale: DEFAULT_LOCALE, timeZone, show: "monthDay" });

/** "Tomorrow", else "Tue, Dec 29". Both are days of the business, `yyyy-mm-dd`. */
export const dayAhead = (day: string, today: string): string =>
  day === addDays(today, 1) ? t("search.tomorrow") : formatDay(day, DEFAULT_LOCALE);

/** "Originally Dec 27" on a job that was done before its planned day (B627), else null. */
export const originalText = (
  { plannedStart }: Pick<JobListItem, "plannedStart">,
  timeZone: string,
): string | null =>
  plannedStart ? t("jobs.originally", { date: dayText(plannedStart, timeZone) }) : null;

/** "3:00 PM" in the business's zone. */
export const timeText = (at: string, timeZone: string): string =>
  formatTime(at, { locale: DEFAULT_LOCALE, timeZone });

/** "$185", with the cents when there are any: money is never rounded away. */
export const moneyText = (cents: number): string =>
  formatMoney(cents as Cents, DEFAULT_LOCALE, "USD", { trimZeroCents: true });

/** "Kevin Brooks, Car key"; with no name, the job type and number. */
export const jobTitle = ({
  customerName,
  jobType,
  number,
}: Pick<BoardJob, "customerName" | "number"> & { jobType: { name: string } }): string =>
  customerName
    ? t("search.rowTitleNamed", { customer: customerName, type: jobType.name })
    : t("search.rowTitle", { type: jobType.name, number });

/** "41 min", "2 h", "1 h 5 min", "2 days". */
export function spanWords(minutes: number): string {
  const { unit, values } = spanOf(minutes);
  return t(`search.span.${unit}`, values);
}

/** How long ago, in the same words. */
export const spanText = (since: string, now: Date): string => spanWords(minutesSince(since, now));

export const noTechLine = (when: string): string => t("search.line.noTech", { when });

interface LateWords {
  line: string;
  tone: "warning" | "error";
}

/** `isMine`: the reader has the job, so it is theirs and not a tech's. */
type LateJob = Parameters<typeof lateNote>[0] & { tech: string; isMine?: boolean };

/** "Mike is 41 min late"; on the way before the start he is not late yet. Null when nothing is late. */
export function lateLine(job: LateJob & { lateSince: string }, now: Date): LateWords;
export function lateLine(job: LateJob, now: Date): LateWords | null;
export function lateLine({ tech, isMine = false, ...job }: LateJob, now: Date): LateWords | null {
  const note = lateNote(job, now);
  if (!note) return null;
  const time = spanText(note.since, now);
  return note.kind === "late"
    ? {
        line: isMine ? t("search.line.lateOwn", { time }) : t("search.line.late", { tech, time }),
        tone: "error",
      }
    : {
        line: t("search.line.onTheWay", { tech: isMine ? t("day.ownedByYou") : tech, time }),
        tone: "warning",
      };
}
