// The reads of Settings, Job types (B475): the list, and with team.manage in this business each
// one's own share and the business default. Without it neither is asked. The API decides.
import {
  codeOf,
  isGoneCode,
  type JobType,
  type JobTypePercent,
  listJobTypePercents,
  listJobTypes,
  type SavedJobType,
  valueOrThrow,
} from "@jovi/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getApi } from "../../../api";
import { useWasRefused } from "../../ui";
import { type Share, shareOfType } from "../job-types";
import { useBusinessSplit } from "./use-team-rows";

const FRESH = { staleTime: 0, gcTime: 0 } as const;

const listKey = (businessId: string) => ["settings", businessId, "job-types"] as const;
const percentsKey = (businessId: string) => ["settings", businessId, "job-type-percents"] as const;

/** The saved one in the place of its older version (same `key`), or last. */
const withSaved = (list: readonly JobType[], saved: JobType): JobType[] =>
  list.some((one) => one.key === saved.key)
    ? list.map((one) => (one.key === saved.key ? saved : one))
    : [...list, saved];

export function useJobTypes(businessId: string, seesShare: boolean) {
  const client = useQueryClient();
  const list = useQuery({
    queryKey: listKey(businessId),
    queryFn: async () =>
      valueOrThrow(await getApi().call(listJobTypes, { query: { businessId } })).jobTypes,
    ...FRESH,
  });
  const percents = useQuery({
    queryKey: percentsKey(businessId),
    queryFn: async () =>
      valueOrThrow(await getApi().call(listJobTypePercents, { query: { businessId } })).percents,
    enabled: seesShare,
    ...FRESH,
  });
  /** The panel's copies go with these (B700). */
  const isRefused = isGoneCode(codeOf(list.error));
  const areSharesRefused = useWasRefused(percents, businessId);
  const split = useBusinessSplit(businessId, seesShare);

  /** Every read on screen, and Get started when Today opens. */
  const refresh = () => void client.invalidateQueries();

  return {
    jobTypes: list.data,
    isRefused,
    areSharesRefused,
    failed: list.isError && !list.isFetching && list.data === undefined,
    retry: () => void list.refetch(),
    /** After a 404: the list now; null when it couldn't be read. */
    readAgain: async (): Promise<readonly JobType[] | null> => {
      if (seesShare) void percents.refetch();
      const { data, isError } = await list.refetch();
      return isError || !data ? null : data;
    },
    defaultPercent: split.data?.defaultTechPercent,
    shareOf: ({ id }: JobType): Share =>
      shareOfType(id, percents.data, percents.isFetching, split.data?.defaultTechPercent),
    retryShares: () => void percents.refetch(),
    refresh,
    /** The row shows what was saved at once, then all is read again. */
    keepSaved: ({ jobType, percent }: SavedJobType) => {
      if (!jobType) return;
      client.setQueryData<JobType[]>(listKey(businessId), (now) => now && withSaved(now, jobType));
      if (percent !== undefined) {
        const line: JobTypePercent = {
          jobTypeId: jobType.id,
          name: jobType.name,
          techPercent: percent,
        };
        client.setQueryData<JobTypePercent[]>(
          percentsKey(businessId),
          (now) => now && [...now.filter((one) => one.jobTypeId !== jobType.id), line],
        );
      }
      refresh();
    },
    /** Nobody knows if a new share was saved: never show the old one until it is read again. */
    forgetShare: ({ id }: JobType) => {
      client.setQueryData<JobTypePercent[]>(percentsKey(businessId), (now) =>
        now?.filter((one) => one.jobTypeId !== id),
      );
      refresh();
    },
    /** No longer offered. */
    drop: ({ key }: JobType) => {
      client.setQueryData<JobType[]>(listKey(businessId), (now) =>
        now?.filter((one) => one.key !== key),
      );
      refresh();
    },
  } as const;
}
export type JobTypesReads = ReturnType<typeof useJobTypes>;
