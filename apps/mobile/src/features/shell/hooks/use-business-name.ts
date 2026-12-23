// The person's businesses by name (B317), in the API's order. Undefined while they load or when the
// read failed: tech-side words then say "the business", a list says "Business 1".
import { HELD_READ_MS, listMyBusinesses } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { api, valueOrThrow } from "../../auth";

export function useBusinessNames(userId: string, enabled = true) {
  // Same key and answer as New job's business row, so one read serves both.
  const mine = useQuery({
    queryKey: ["myBusinesses", userId] as const,
    queryFn: async () => valueOrThrow(await api.call(listMyBusinesses, {})).businesses,
    staleTime: HELD_READ_MS,
    enabled,
  });
  return mine.data;
}

/** One business's name; null while it is not read. */
export const useBusinessName = (
  userId: string,
  businessId: string,
  enabled = true,
): string | null =>
  useBusinessNames(userId, enabled)?.find((business) => business.id === businessId)?.name ?? null;
