// Business settings' reads as hooks (B476). Rules in ../read.ts. On while the app is in front, and stale at
// once: another person may have changed the business.
import { ApiFailure, codeOf, type Refused } from "@jovi/shared";
import {
  type QueryClient,
  queryOptions,
  type UseQueryResult,
  useQuery,
} from "@tanstack/react-query";
import { useCallback } from "react";
import { api } from "../../auth";
import { useAppActive } from "../../shell";
import { refuseTeam } from "../../team";
import { type JobTypesLoad, readJobTypes } from "../job-types";
import { detailsKey, detailsOptions, type Read, splitKey, splitOptions } from "../read";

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

/** The access is gone: what is held of this business makes room for the refusal, names and phones too. */
export function refuseBusiness(client: QueryClient, businessId: string, refused: Refused) {
  client.setQueriesData({ queryKey: detailsKey(businessId) }, refused);
  client.setQueriesData({ queryKey: splitKey(businessId) }, refused);
  const jobTypes = jobTypesKey(businessId);
  // The share sheet's read is under this key and has the techs in it.
  client.removeQueries({ queryKey: [...jobTypes, "sheet"] });
  client.setQueriesData({ queryKey: jobTypes, exact: true }, { status: "refused", ...refused });
  refuseTeam(client, businessId, refused);
}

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
