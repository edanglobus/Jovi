// The customer's email an estimate or an invoice goes to (B334, B562).
import { getCustomer, valueOrThrow } from "@jovi/shared";
import { getApi } from "../../api";

const readEmail = async (businessId: string, customerId: string): Promise<string | null> =>
  valueOrThrow(await getApi().call(getCustomer, { params: { customerId }, query: { businessId } }))
    .customer.email;

/** Needs `customer.view`. It leaves memory with the page. */
export const customerEmailQuery = (businessId: string, customerId: string) => ({
  queryKey: ["jobs", "customer-email", businessId, customerId] as const,
  queryFn: () => readEmail(businessId, customerId),
  retry: false,
  staleTime: 0,
  gcTime: 0,
});
