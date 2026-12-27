// The calendar's API calls through the web's typed client. A failure throws its error code.
import {
  assignJob,
  type CalendarJob,
  type CalendarView,
  calendarRequest,
  getBoard,
  getCalendar,
  getFreeTechs,
  takeBackJob,
  valueOrThrow,
} from "@jovi/shared";
import { getApi } from "../../api";
import { personName } from "../../i18n";
import { findJobRow, type JobRowFilter } from "../jobs";

/** The day (`days` 1) or the Monday-to-Sunday week that holds `day` (`days` 7). */
export const readCalendar = async (businessId: string, view: CalendarView, day: string) =>
  valueOrThrow(
    await getApi().call(getCalendar, {
      query: { businessId, ...calendarRequest(view, day), includeCanceled: "true" },
    }),
  );

/** Every tech now, from Today's board: on a job, or free until when. */
export const readTechsNow = async (businessId: string) =>
  valueOrThrow(await getApi().call(getBoard, { query: { businessId } })).techs;

const SECOND_MS = 1000;

/** A job a side panel can open: what it says until its row is read, and what finds that row. */
export type SideJob = Pick<CalendarJob, "id" | "customerName" | "jobType"> &
  ({ number: number } | (Pick<CalendarJob, "start"> & { number?: number | undefined }));

/** One search finds it: by its number, which never moves, else by its start (an API from before B883). */
function rowFilter(job: SideJob): JobRowFilter {
  if (!("start" in job)) return { number: job.number };
  if (job.number !== undefined) return { number: job.number };
  return { from: job.start, to: new Date(Date.parse(job.start) + SECOND_MS).toISOString() };
}

/** The job's row in the Jobs table, for its side panel; null when it is no longer found there. */
export const readJobRow = (businessId: string, job: SideJob, signal: AbortSignal) =>
  findJobRow(businessId, job.id, rowFilter(job), signal);

/** Who is free for the job's time, free first (the drawer's tech list). The API names an erased
 * person "". */
export const readFreeTechs = async (businessId: string, jobId: string) => {
  const free = valueOrThrow(
    await getApi().call(getFreeTechs, { params: { jobId }, query: { businessId } }),
  );
  return { ...free, techs: free.techs.map((tech) => ({ ...tech, name: personName(tech.name) })) };
};

/** Gives a job not taken yet to the tech, no accept step (F2). */
export const assignTech = async (
  businessId: string,
  jobId: string,
  techId: string,
  allowOverlap: boolean,
) =>
  valueOrThrow(
    await getApi().call(assignJob, {
      params: { jobId },
      body: { businessId, techId, allowOverlap },
    }),
  );

/** Moves a taken job to another tech (B109 take back with `techId`). */
export const moveTech = async (
  businessId: string,
  jobId: string,
  techId: string,
  allowOverlap: boolean,
) =>
  valueOrThrow(
    await getApi().call(takeBackJob, {
      params: { jobId },
      body: { businessId, techId, allowOverlap },
    }),
  );
