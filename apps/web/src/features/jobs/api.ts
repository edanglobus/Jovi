// The jobs table's API calls through the web's typed client. A failure throws its error code.
import { getCalendar, type JobSearch, searchJobs } from "@jovi/shared";
import { getApi } from "../../api";
import { valueOrThrow } from "../../api-failure";

/** One page of the search (POST, so the search text stays out of URLs and logs). */
export const readJobs = async (body: JobSearch) =>
  valueOrThrow(await getApi().call(searchJobs, { body }));

/** The business time zone and tech names, from one calendar day (no members route yet, B114). */
export const readBusinessDay = async (businessId: string, day: string) => {
  const calendar = valueOrThrow(
    await getApi().call(getCalendar, { query: { businessId, from: day, days: 1 } }),
  );
  return { timeZone: calendar.timeZone, techs: calendar.techs };
};
