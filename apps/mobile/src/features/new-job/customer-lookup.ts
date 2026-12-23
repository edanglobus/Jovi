// Who has the typed phone (F1), as a query. Plain, so vitest tests its rules without the auth door.
import { type ApiClient, lookupCustomer, valueOrThrow } from "@jovi/shared";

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
