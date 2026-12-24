// Business settings' reads as hooks (B476). Rules in ../read.ts. On while the app is in front, and stale at
// once: another person may have changed the business.
import { ApiFailure, codeOf, type Refused } from "@jovi/shared";
import {
  type QueryClient,
  type QueryKey,
  queryOptions,
  type UseQueryResult,
  useQuery,
} from "@tanstack/react-query";
import { useCallback } from "react";
import { api } from "../../auth";
import { useAppActive } from "../../shell";
import { teamKeys } from "../../team";
import type { EditPart } from "../business";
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
export async function refuseBusiness(client: QueryClient, businessId: string, refused: Refused) {
  const jobTypes = jobTypesKey(businessId);
  const keys = [detailsKey(businessId), splitKey(businessId), ...teamKeys(businessId)];
  // A read on its way would write over the refusal. Its cancel puts the last answer back, so wait.
  await Promise.all([...keys, jobTypes].map((queryKey) => client.cancelQueries({ queryKey })));
  for (const queryKey of keys) client.setQueriesData({ queryKey }, refused);
  // The share sheet's read is under this key and has the techs in it.
  client.removeQueries({ queryKey: [...jobTypes, "sheet"] });
  client.setQueriesData({ queryKey: jobTypes, exact: true }, { status: "refused", ...refused });
}

/** After a save: only the reads it changes are asked again. */
export function readSavedAgain(client: QueryClient, businessId: string, part: EditPart) {
  // Another zone moves the days and months of every read.
  if (part === "time-zone") return client.invalidateQueries();
  const changed: QueryKey[] = [
    detailsKey(businessId),
    splitKey(businessId),
    jobTypesKey(businessId),
    ...teamKeys(businessId),
  ];
  // Keys of the shell, insights and owner-job features.
  if (part === "contact") changed.push(["myBusinesses"]);
  if (part === "share") changed.push(["ownPay"], ["ownerJob", businessId]);
  return Promise.all(changed.map((queryKey) => client.invalidateQueries({ queryKey })));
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
