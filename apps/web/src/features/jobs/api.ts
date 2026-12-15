// The jobs table's API calls through the web's typed client. A failure throws its error code.
import { type JobSearch, searchJobs } from "@jovi/shared";
import { getApi } from "../../api";
import { valueOrThrow } from "../../api-failure";

/** One page of the search (POST, so the search text stays out of URLs and logs). */
export const readJobs = async (body: JobSearch) =>
  valueOrThrow(await getApi().call(searchJobs, { body }));
