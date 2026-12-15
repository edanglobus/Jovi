// The customers page's API calls through the web's typed client. A failure throws its error code.
import { type CustomerSearch, type JobSearch, searchCustomers, searchJobs } from "@jovi/shared";
import { getApi } from "../../api";
import { valueOrThrow } from "../../api-failure";

/** One page of customers (POST, so the search text stays out of URLs and logs). */
export const readCustomers = async (body: CustomerSearch) =>
  valueOrThrow(await getApi().call(searchCustomers, { body }));

/** One page of a customer's jobs for the drawer. */
export const readCustomerJobs = async (body: JobSearch) =>
  valueOrThrow(await getApi().call(searchJobs, { body }));
