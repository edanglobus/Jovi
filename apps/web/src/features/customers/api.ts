// The customers page's API calls through the web's typed client. A failure throws its error code.
import {
  type CustomerSearch,
  type EditCustomer,
  getCustomer,
  type JobSearch,
  listCustomerFilterChoices,
  listSavedCustomerFilters,
  type SaveCustomerFilters,
  saveCustomerFilters,
  searchCustomers,
  searchJobs,
  sendCustomerEdit,
  valueOrThrow,
} from "@jovi/shared";
import { getApi } from "../../api";

/** One page of customers (POST, so the search text stays out of URLs and logs). */
export const readCustomers = async (body: CustomerSearch) =>
  valueOrThrow(await getApi().call(searchCustomers, { body }));

/** One page of a customer's jobs for the drawer. */
export const readCustomerJobs = async (body: JobSearch) =>
  valueOrThrow(await getApi().call(searchJobs, { body }));

/** One customer, for a drawer opened from the URL when they are not on the shown page (B255). */
export const readCustomer = async (businessId: string, customerId: string) =>
  valueOrThrow(await getApi().call(getCustomer, { params: { customerId }, query: { businessId } }))
    .customer;

export const saveCustomer = async (customerId: string, body: EditCustomer) =>
  sendCustomerEdit(getApi().call, customerId, body);

export const readFilterChoices = async (businessId: string) =>
  valueOrThrow(await getApi().call(listCustomerFilterChoices, { query: { businessId } }));

export const readKeptFilters = async (businessId: string) =>
  valueOrThrow(await getApi().call(listSavedCustomerFilters, { query: { businessId } }))
    .savedFilters;

export const keepFilters = (body: SaveCustomerFilters) =>
  getApi().call(saveCustomerFilters, { body });
