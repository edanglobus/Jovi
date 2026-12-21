// The business name for tech-side words (B317). Null while it loads or if it failed: the words
// then say "the business".
import { HELD_READ_MS, listMyBusinesses } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { api, valueOrThrow } from "../../auth";

export function useBusinessName(userId: string, businessId: string, enabled = true): string | null {
  // Same key and answer as New job's business row, so one read serves both.
  const mine = useQuery({
    queryKey: ["myBusinesses", userId] as const,
    queryFn: async () => valueOrThrow(await api.call(listMyBusinesses, {})).businesses,
    staleTime: HELD_READ_MS,
    enabled,
  });
  return mine.data?.find((business) => business.id === businessId)?.name ?? null;
}
