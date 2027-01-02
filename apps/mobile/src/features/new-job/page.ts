// What New job's one page says (B1033): the rows, the time on its pill and the main button. Plain, so vitest can
// test it. The rules both apps share are shared's new-job-page.ts and new-job-time.ts.
// Spec: agent-os/specs/2027-01-02-0945-new-job-and-who-goes
import {
  addDays,
  businessClock,
  DEFAULT_LOCALE,
  dateTimeFormat,
  formatDay,
  formatTime,
  type JobType,
  type MissingPart,
  missingDigits,
  saidLength,
  type WhenPart,
} from "@jovi/shared";
import { t } from "../../i18n";
import { lengthText } from "../job-time";
import { type FieldErrors, lookupPhone, type NewJobDraft } from "./form";

/** "2 digits missing", or that it is no number at all; undefined: it is one, or nothing is typed. */
export function phoneTrouble(phone: string): string | undefined {
  if (phone.trim() === "" || lookupPhone(phone) !== null) return undefined;
  const count = missingDigits(phone);
  return count === null ? t("newJob.page.phoneCheck") : t("newJob.page.phoneMissing", { count });
}

const utcNoon = (day: string) => new Date(`${day}T12:00:00.000Z`);

/** "Today", "Tomorrow", "Tue 5" in this month, "Fri, Feb 5" after it. */
function dayWords(day: string, today: string): string {
  if (day === today) return t("newJob.when.todayWord");
  if (day === addDays(today, 1)) return t("newJob.page.tomorrow");
  if (day.slice(0, 7) !== today.slice(0, 7)) return formatDay(day, DEFAULT_LOCALE);
  const weekday = dateTimeFormat(DEFAULT_LOCALE, { weekday: "short", timeZone: "UTC" });
  return t("newJob.page.day", {
    weekday: weekday.format(utcNoon(day)),
    date: String(Number(day.slice(-2))),
  });
}

/** "Today, 5:15 PM", "Tue 5, 9:45 AM". */
export function startWords(at: string, now: Date, timeZone: string): string {
  const { day } = businessClock(new Date(at), timeZone);
  return t("newJob.when.at", {
    day: dayWords(day, businessClock(now, timeZone).day),
    time: formatTime(at, { locale: DEFAULT_LOCALE, timeZone }),
  });
}

/** The same inside a sentence: "now", "today at 5:15 PM", "Tue 5 at 9:45 AM". */
function startInLine(part: WhenPart, now: Date, timeZone: string | undefined): string | null {
  const { when, scheduledAt } = part;
  if (when === "now") return t("newJob.line.now");
  if (!scheduledAt || !timeZone) return null;
  const { day } = businessClock(new Date(scheduledAt), timeZone);
  const today = businessClock(now, timeZone).day;
  const words = dayWords(day, today);
  return t("newJob.page.dayAt", {
    day: day <= addDays(today, 1) ? words.toLowerCase() : words,
    time: formatTime(scheduledAt, { locale: DEFAULT_LOCALE, timeZone }),
  });
}

/** Under Who goes: "Car key, now, $200". */
export const jobLine = (
  draft: NewJobDraft,
  job: { jobType: JobType | undefined; now: Date; timeZone: string | undefined },
): string =>
  [job.jobType?.name, startInLine(draft, job.now, job.timeZone), draft.price]
    .filter(Boolean)
    .join(", ");

/** The row Note and more: all that is filled in behind it. `tax` only when it is not the business's own. */
export function moreWords(draft: NewJobDraft, jobType: JobType | undefined): string {
  const { notes, urgent, aptNote, customerEmail, tax, durationMinutes } = draft;
  const said =
    jobType && durationMinutes !== null
      ? saidLength(durationMinutes, jobType.durationMinutes)
      : null;
  return [
    notes.trim(),
    urgent ? t("newJob.urgent") : "",
    aptNote.trim(),
    customerEmail.trim(),
    tax === null
      ? ""
      : tax.trim()
        ? t("newJob.page.taxOf", { tax: tax.trim() })
        : t("priced.noTax"),
    said === null ? "" : lengthText(said),
  ]
    .filter(Boolean)
    .join(", ");
}

const MORE_PATHS = ["notes", "customerEmail", "taxBasisPoints", "durationMinutes", "urgent"];

/** A problem behind the row Note and more. */
export const hasMoreTrouble = (errors: FieldErrors): boolean =>
  MORE_PATHS.some((path) => errors[path] !== undefined);

/** "Next: phone", or "Fix the phone" when it is typed and is not one. */
export const nextWords = (part: MissingPart, draft: NewJobDraft): string =>
  part === "phone" && draft.phone.trim() !== ""
    ? t("newJob.page.fixPhone")
    : t(`newJob.first.${part}`);
