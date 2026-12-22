// The calendar's API calls through the web's typed client. A failure throws its error code.
import {
  assignJob,
  type CalendarView,
  calendarRequest,
  getCalendar,
  getFreeTechs,
  takeBackJob,
  valueOrThrow,
} from "@jovi/shared";
import { getApi } from "../../api";
import { personName } from "../../i18n";

/** The day (`days` 1) or the Monday-to-Sunday week that holds `day` (`days` 7). */
export const readCalendar = async (businessId: string, view: CalendarView, day: string) =>
  valueOrThrow(
    await getApi().call(getCalendar, { query: { businessId, ...calendarRequest(view, day) } }),
  );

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
