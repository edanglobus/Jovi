// Who has the typed phone (F1), as a query. Plain, so vitest tests its rules without the auth door.
import { type ApiClient, type CustomerLookup, lookupCustomer, valueOrThrow } from "@jovi/shared";

/**
 * The customer with this phone, once it is a full number. Only for people who see customers; the
 * API checks again. The phone goes in the body, never the URL.
 */
export const customerLookupOptions = (ask: {
  api: Pick<ApiClient, "call">;
  businessId: string;
  phone: string | null;
  canSeeCustomers: boolean;
}) => {
  const { api, businessId, phone, canSeeCustomers } = ask;
  return {
    queryKey: ["customerLookup", businessId, phone] as const,
    enabled: canSeeCustomers && phone !== null,
    queryFn: async () =>
      valueOrThrow(await api.call(lookupCustomer, { body: { businessId, phone: phone ?? "" } }))
        .customer,
  };
};

/**
 * The customer to show for the typed phone. A read that is off still answers from memory, so one read
 * before `customer.view` was lost, or for the last number, must not show.
 */
export const knownCustomer = (ask: {
  canSeeCustomers: boolean;
  found: CustomerLookup | null | undefined;
  phone: string | null;
}): CustomerLookup | null =>
  ask.canSeeCustomers && ask.found && ask.found.phone === ask.phone ? ask.found : null;
