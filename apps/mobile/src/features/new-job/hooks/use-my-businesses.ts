// The caller's businesses with names (GET /v1/me/businesses, B80), for the Business row and sheet.
import { HELD_READ_MS, listMyBusinesses } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { api, valueOrThrow } from "../../auth";

/** Keyed by person, so two logins on one phone never share it. Only read when the row shows. */
export function useMyBusinesses(userId: string, enabled: boolean) {
  return useQuery({
    queryKey: ["myBusinesses", userId] as const,
    queryFn: async () => valueOrThrow(await api.call(listMyBusinesses, {})).businesses,
    staleTime: HELD_READ_MS,
    enabled,
  });
}
