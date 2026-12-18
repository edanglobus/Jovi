// The jobs table's API calls through the web's typed client. A failure throws its error code.
import { getJobDetail, type JobSearch, searchJobs } from "@jovi/shared";
import { getApi } from "../../api";
import { valueOrThrow } from "../../api-failure";

/** One page of the search (POST, so the search text stays out of URLs and logs). */
export const readJobs = async (body: JobSearch) =>
  valueOrThrow(await getApi().call(searchJobs, { body }));

/** One job as the owner sees it: contact (with customer.view) and timeline (B157). */
export const readJobDetail = async (businessId: string, jobId: string) =>
  valueOrThrow(await getApi().call(getJobDetail, { params: { jobId }, query: { businessId } })).job;
