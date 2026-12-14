import { lookupCustomer } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { api } from "../../auth";
import { valueOrThrow } from "../api-error";

/**
 * The customer with this phone, once it is a full number (F1). Only for people who see
 * customers; the API checks again. The phone goes in the body, never the URL.
 */
export function useCustomerLookup(businessId: string, phone: string | null, enabled: boolean) {
  return useQuery({
    queryKey: ["customerLookup", businessId, phone],
    enabled: enabled && phone !== null,
    queryFn: async () =>
      valueOrThrow(await api.call(lookupCustomer, { body: { businessId, phone: phone ?? "" } }))
        .customer,
  });
}
