// The dashboard's API calls through the web's typed client. A failure throws its error code.
import { getBoard, getCalendar, searchJobs, valueOrThrow } from "@jovi/shared";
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
