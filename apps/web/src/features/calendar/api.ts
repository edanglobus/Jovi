// The calendar's API calls through the web's typed client. A failure throws its error code.
import {
  assignJob,
  type CalendarJob,
  type CalendarView,
  calendarRequest,
  getBoard,
  getCalendar,
  getFreeTechs,
  searchJobsTable,
  takeBackJob,
  valueOrThrow,
} from "@jovi/shared";
import { getApi } from "../../api";
import { personName } from "../../i18n";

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
/** The most rows one page may have: jobs that start in the same second are few. */
const ROWS_LIMIT = 100;

/** The job's row in the Jobs table, for its side panel; null when it is no longer at that time. */
export const readJobRow = async (businessId: string, { id, start }: CalendarJob) => {
  const to = new Date(Date.parse(start) + SECOND_MS).toISOString();
  const page = valueOrThrow(
    await getApi().call(searchJobsTable, {
      body: { businessId, from: start, to, limit: ROWS_LIMIT },
    }),
  );
  return page.items.find((row) => row.id === id) ?? null;
};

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
