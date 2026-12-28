// The dashboard's API calls through the web's typed client. A failure throws its error code.
import {
  doJobNow,
  getBoard,
  getCalendar,
  getGetStarted,
  hideGetStarted,
  type MovableStatus,
  moveJobStatus,
  searchJobs,
  valueOrThrow,
} from "@jovi/shared";
import { getApi } from "../../api";

export { codeOf } from "@jovi/shared";

export const readBoard = async (businessId: string) =>
  valueOrThrow(await getApi().call(getBoard, { query: { businessId } }));

/** The jobs that start on `day` (the board's own day), by start. */
export const readSchedule = async (businessId: string, day: string) =>
  valueOrThrow(await getApi().call(getCalendar, { query: { businessId, from: day, days: 1 } }));

/** Whether the business has any job at all, any day or status (B286: the new owner home). */
export const hasAnyJob = async (businessId: string) =>
  valueOrThrow(await getApi().call(searchJobs, { body: { businessId, limit: 1 } })).items.length >
  0;

/** `techId`: the tech the row showed. */
export const sendDoNow = async (
  jobId: string,
  body: { businessId: string; techId: string; allowOverlap: boolean },
) => valueOrThrow(await getApi().call(doJobNow, { params: { jobId }, body }));

/** On the way or arrived, on the person's own job. `techId`: the tech the row showed. */
export const sendOwnStep = async (
  jobId: string,
  body: { businessId: string; status: MovableStatus; techId: string | undefined },
) => valueOrThrow(await getApi().call(moveJobStatus, { params: { jobId }, body }));

/** The get started checklist and whether its card shows (B330). */
export const readGetStarted = async (businessId: string) =>
  valueOrThrow(await getApi().call(getGetStarted, { query: { businessId, steps: "needed" } }));

/** Hides the card for the whole business; answers the checklist. */
export const sendHideGetStarted = async (businessId: string) =>
  valueOrThrow(await getApi().call(hideGetStarted, { body: { businessId } }));
