// What a row of Today needs for Do it now (B764). Plain TS, so rows are tested without React Native.
import { businessClock, DEFAULT_LOCALE, formatDay, type JobStatus, mayDoNow } from "@jovi/shared";
import { personName } from "../../i18n";
import { commas, timeText } from "../job-words";

export interface NowJob {
  businessId: string;
  id: string;
  /** The row's title, for the button's name. */
  title: string;
  /** Null for the person's own job: nobody else is told. */
  tech: { id: string; name: string } | null;
  /** "Tue, Dec 29, 3:00 PM". */
  planned: string;
}

/** Null when the person may not, or someone set off to it. Display only: the API decides. */
export function nowJob(
  job: {
    businessId: string;
    id: string;
    status: JobStatus;
    title: string;
    techId: string | null;
    techName: string | null;
    start: string;
  },
  view: { userId: string; actions: readonly string[]; timeZone: string },
): NowJob | null {
  const { businessId, id, title, techId, techName, start } = job;
  if (techId === null || !mayDoNow(job, view.actions, view.userId)) return null;
  const { day } = businessClock(new Date(start), view.timeZone);
  return {
    businessId,
    id,
    title,
    tech: techId === view.userId ? null : { id: techId, name: personName(techName) },
    planned: commas([formatDay(day, DEFAULT_LOCALE), timeText(start, view.timeZone)]),
  };
}
