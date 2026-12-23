// The Tech share and Team rows' reads and save (B474). Each needs team.manage in this business; without
// it nothing is asked. The API decides.
import {
  getBusinessSplit,
  listInvites,
  listMembers,
  setBusinessSplit,
  valueOrThrow,
} from "@jovi/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getApi } from "../../../api";
import { type SaveAnswer, saveProblem } from "./use-row-form";

/** Names and phones leave memory with the page. */
const FRESH = { staleTime: 0, gcTime: 0 } as const;

const splitKey = (businessId: string) => ["settings", businessId, "split"] as const;

/** The business default share; Job types reads it too (B475). */
export const useBusinessSplit = (businessId: string, enabled: boolean) =>
  useQuery({
    queryKey: splitKey(businessId),
    queryFn: async () =>
      valueOrThrow(await getApi().call(getBusinessSplit, { params: { businessId } })).split,
    enabled,
    ...FRESH,
  });

export function useTeamRows(businessId: string, enabled: boolean) {
  const client = useQueryClient();
  const split = useBusinessSplit(businessId, enabled);
  const members = useQuery({
    queryKey: ["settings", businessId, "members"],
    queryFn: async () =>
      valueOrThrow(await getApi().call(listMembers, { query: { businessId } })).members,
    enabled,
    ...FRESH,
  });
  const invites = useQuery({
    queryKey: ["settings", businessId, "invites"],
    queryFn: async () =>
      valueOrThrow(await getApi().call(listInvites, { query: { businessId } })).invites,
    enabled,
    ...FRESH,
  });

  const saveShare = async (defaultTechPercent: number): Promise<SaveAnswer> => {
    const result = await getApi().call(setBusinessSplit, {
      params: { businessId },
      body: { defaultTechPercent },
    });
    if (!result.ok) return saveProblem(result);
    client.setQueryData(splitKey(businessId), result.value.split);
    void client.invalidateQueries();
    return { kind: "saved" };
  };

  const failed = (query: { isError: boolean; isFetching: boolean; data: unknown }) =>
    query.isError && !query.isFetching && query.data === undefined;
  return {
    share: {
      percent: split.data?.defaultTechPercent,
      failed: failed(split),
      retry: () => void split.refetch(),
    },
    team: {
      members: members.data,
      invites: invites.data,
      failed: failed(members) || failed(invites),
      retry: () => {
        if (members.data === undefined) void members.refetch();
        if (invites.data === undefined) void invites.refetch();
      },
    },
    saveShare,
  } as const;
}
export type TeamRows = ReturnType<typeof useTeamRows>;
