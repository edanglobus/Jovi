// The New job drawer's API calls through the web's typed client. Reads throw their error code
// (TanStack Query); Create job goes through `dispatchCall` and sorts the answers itself.
import {
  type AddressSuggestion,
  getBusinessSplit,
  HELD_READ_MS,
  listJobTypes,
  lookupCustomer,
  suggestAddresses,
} from "@jovi/shared";
import { getApi } from "../../api";
import { valueOrThrow } from "../../api-failure";
import type { DispatchCall } from "./dispatch";

/** The business's live job types in pack order, with their custom fields. */
export const readJobTypes = async (businessId: string) =>
  valueOrThrow(await getApi().call(listJobTypes, { query: { businessId } })).jobTypes;

/** Job types rarely change, so the drawer holds them 5 minutes (B179). */
export const jobTypesQuery = (businessId: string) => ({
  queryKey: ["newJob", "jobTypes", businessId] as const,
  queryFn: () => readJobTypes(businessId),
  staleTime: HELD_READ_MS,
});

/** The business default percent for the Who gets it line (B187); held like the job types. */
export const splitQuery = (businessId: string) => ({
  queryKey: ["newJob", "split", businessId] as const,
  queryFn: async () =>
    valueOrThrow(await getApi().call(getBusinessSplit, { params: { businessId } })).split,
  staleTime: HELD_READ_MS,
});

/** The customer with this E.164 phone, or null. The phone goes in the body, never the URL. */
export const readCustomer = async (businessId: string, phone: string) =>
  valueOrThrow(await getApi().call(lookupCustomer, { body: { businessId, phone } })).customer;

/**
 * Up to 5 suggestions for the typed address. Any failure (maps down, too many searches) answers
 * none: the address is then sent as typed.
 */
export async function readSuggestions(
  businessId: string,
  text: string,
  sessionToken: string,
): Promise<AddressSuggestion[]> {
  const result = await getApi().call(suggestAddresses, {
    body: { businessId, text, sessionToken },
  });
  return result.ok ? result.value.suggestions : [];
}

export const dispatchCall: DispatchCall = (route, input) => getApi().call(route, input as never);
