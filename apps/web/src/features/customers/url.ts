// The /customers URL's search (B255). A file of its own: the route needs it in the first load.
import { isUuid } from "@jovi/shared";

/** The page's URL search: `customer`, the customer whose drawer opens (the job drawer's Open). */
export const customersSearch = (search: Record<string, unknown>): { customer?: string } =>
  typeof search.customer === "string" && isUuid(search.customer)
    ? { customer: search.customer }
    : {};
