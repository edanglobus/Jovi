import type { CustomerLookup } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { api } from "../../auth";
import { openJobOptions } from "../open-job";

/** When this customer's next job is; null: none, or not known. */
export function useOpenJob(businessId: string, customer: CustomerLookup | null, canList: boolean) {
  const customerId = customer?.id ?? null;
  const { data } = useQuery(openJobOptions({ api, businessId, customerId, canList }));
  return (customer && data?.start) ?? null;
}
