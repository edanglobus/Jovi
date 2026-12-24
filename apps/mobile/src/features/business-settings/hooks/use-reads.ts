// Business settings' reads as hooks (B476). Rules in ../read.ts. On while the app is in front, and stale at
// once: another person may have changed the business.
import { ApiFailure, codeOf, type Refused } from "@jovi/shared";
import { queryOptions, type UseQueryResult, useQuery } from "@tanstack/react-query";
import { useCallback } from "react";
import { api } from "../../auth";
import { useAppActive } from "../../shell";
import { type JobTypesLoad, readJobTypes } from "../job-types";
import { detailsOptions, type Read, splitOptions } from "../read";

export const jobTypesKey = (businessId: string) => ["jobTypePercents", businessId] as const;

/** A failed read is an error, so the last one stays; a refusal is an answer. */
export const jobTypesOptions = (businessId: string) =>
  queryOptions({
    queryKey: jobTypesKey(businessId),
    queryFn: async (): Promise<JobTypesLoad> => {
      const load = await readJobTypes({ call: api.call, businessId });
      if (load.status === "failed") throw new ApiFailure("internal_error");
      if (load.status === "offline") throw new ApiFailure("service_unavailable");
      return load;
    },
    retry: false,
  });

export const errorCodeOf = (error: Error | null): string | null =>
  error ? (codeOf(error) ?? "internal_error") : null;

function useRead<T>(query: UseQueryResult<T | Refused>, isOn: boolean) {
  const { data, error, refetch } = query;
  const read: Read<T> = { data, errorCode: errorCodeOf(error) };
  // `refetch` asks also when the query is off; one on its way is not asked twice.
  const readAgain = useCallback(
    async () => (isOn ? void (await refetch({ cancelRefetch: false })) : undefined),
    [isOn, refetch],
  );
  return { read, readAgain };
}

export function useDetailsRead(businessId: string, isOn: boolean) {
  const enabled = useAppActive() && isOn;
  const query = useQuery({ ...detailsOptions(api.call, businessId), enabled, staleTime: 0 });
  return useRead(query, isOn);
}

export function useSplitRead(businessId: string, isOn: boolean) {
  const enabled = useAppActive() && isOn;
  const query = useQuery({ ...splitOptions(api.call, businessId), enabled, staleTime: 0 });
  return useRead(query, isOn);
}

export function useJobTypesRead(businessId: string, isOn: boolean) {
  const enabled = useAppActive() && isOn;
  const query = useQuery({ ...jobTypesOptions(businessId), enabled, staleTime: 0 });
  return useRead(query, isOn);
}
