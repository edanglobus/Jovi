// The overlap dialog's words on 409 tech_busy (F11): New job's assign and Edit job (B273).
// Spec: agent-os/specs/2026-12-15-0110-calendar-slot-new-job
import { type Calendar, DEFAULT_LOCALE, formatTime } from "@jovi/shared";
import { t } from "../../i18n";
import { lengthText } from "./length";

const MINUTE_MS = 60_000;

/** "4:30–5:30 PM"; both periods when they differ ("11:30 AM–12:30 PM"). */
function rangeText(start: Date, end: Date, timeZone: string): string {
  const from = formatTime(start, { locale: DEFAULT_LOCALE, timeZone });
  const to = formatTime(end, { locale: DEFAULT_LOCALE, timeZone });
  const period = (text: string) => text.split(" ")[1];
  const shortFrom = period(from) === period(to) ? from.split(" ")[0] : from;
  return `${shortFrom}–${to}`;
}

/** The overlap dialog's words: the first busy job found in the held calendar, else the short form. */
export function overlapDialog(input: {
  techName: string;
  /** I'll take it: "You" words, and always the short body. */
  self?: boolean;
  busyJobIds: readonly string[];
  calendar: Calendar | undefined;
  scheduledAt: string;
  durationMinutes: number;
}): { title: string; body: string; pickAnother: string; anyway: string } {
  const name = input.techName;
  if (input.self) {
    return {
      title: t("newJob.overlap.self.title"),
      body: t("newJob.overlap.self.short"),
      pickAnother: t("newJob.overlap.pickAnother"),
      anyway: t("newJob.overlap.self.anyway"),
    };
  }
  const busy = input.calendar?.jobs.find((job) => input.busyJobIds.includes(job.id));
  const words = {
    title: t("newJob.overlap.title", { name }),
    pickAnother: t("newJob.overlap.pickAnother"),
    anyway: t("newJob.overlap.anyway", { name }),
  };
  if (!busy || !input.calendar) return { ...words, body: t("newJob.overlap.short", { name }) };
  const busyStart = new Date(busy.start);
  const busyEnd = new Date(busyStart.getTime() + busy.minutes * MINUTE_MS);
  const start = Date.parse(input.scheduledAt);
  const end = start + input.durationMinutes * MINUTE_MS;
  const shared = Math.min(end, busyEnd.getTime()) - Math.max(start, busyStart.getTime());
  const body = t("newJob.overlap.body", {
    name,
    job: busy.jobType.name,
    range: rangeText(busyStart, busyEnd, input.calendar.timeZone),
    length: lengthText(input.durationMinutes),
    overlap: lengthText(Math.max(0, Math.round(shared / MINUTE_MS))),
  });
  return { ...words, body };
}
