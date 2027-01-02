import { isRefused, orRefused, searchCustomers } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { api, useSignedIn, valueOrThrow } from "../../auth";
import { CUSTOMERS_KEY } from "../customers-read";

/** How many customers there are ("214"), for More; null: not read, or none. No name is kept. */
export function useCustomerCount(maySee: boolean): string | null {
  const userId = useSignedIn()?.userId;
  const { data } = useQuery({
    queryKey: [...CUSTOMERS_KEY, "count", userId],
    queryFn: () =>
      orRefused(async () => {
        const body = { limit: 1, order: "last_job" as const };
        return valueOrThrow(await api.call(searchCustomers, { body })).total;
      }),
    enabled: maySee,
    staleTime: 60_000,
  });
  return typeof data === "number" && !isRefused(data) && data > 0
    ? data.toLocaleString("en-US")
    : null;
}
