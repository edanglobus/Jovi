// The Job types page (B299, B582): the list, what the person may change, and the reads that go again after
// a write. The sheet's own state is in use-job-type-sheet.ts. Rules in ../job-types.ts.
import type { JobType } from "@jovi/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { useSignedIn } from "../../auth";
import { jobTypesView } from "../job-types";
import { accessOf } from "../read";
import { errorCodeOf, jobTypesKey, jobTypesOptions } from "./use-reads";

/** New job's held types: its own key, as its door brings screens. */
const heldTypesKey = (businessId: string) => ["jobTypes", businessId] as const;

export function useJobTypes(businessId: string) {
  const client = useQueryClient();
  const access = accessOf(businessId, useSignedIn()?.businesses ?? {});
  const query = useQuery(jobTypesOptions(businessId));
  const { data } = query;
  const isRefused = data?.status === "refused";
  const errorCode = errorCodeOf(query.error);
  const failed = { status: errorCode === "service_unavailable" ? "offline" : "failed" } as const;
  const isWaiting = query.isFetching && (errorCode !== null || data?.status !== "loaded");

  // The access is gone: New job's copy of the prices and the sheet's techs go too.
  useEffect(() => {
    if (!isRefused) return;
    client.removeQueries({ queryKey: heldTypesKey(businessId) });
    client.removeQueries({ queryKey: [...jobTypesKey(businessId), "sheet"] });
  }, [isRefused, client, businessId]);

  return {
    view: jobTypesView(
      isWaiting ? { status: "loading" } : errorCode ? failed : (data ?? { status: "loading" }),
    ),
    canEdit: access.business,
    isRefused,
    retry: () => void query.refetch(),
    typeOf: (id: string): JobType | undefined =>
      data?.status === "loaded" ? data.jobTypes.find((one) => one.id === id) : undefined,
    /** After a 404: the list now; null when it couldn't be read. */
    readAgain: async (): Promise<readonly JobType[] | null> => {
      const { data: now, isError } = await query.refetch();
      return isError || now?.status !== "loaded" ? null : now.jobTypes;
    },
    /** After a write: this list, New job's types and the Get started card. */
    refresh: () => {
      for (const queryKey of [
        jobTypesKey(businessId),
        heldTypesKey(businessId),
        ["getStarted", businessId],
      ]) {
        void client.invalidateQueries({ queryKey });
      }
    },
  };
}
export type JobTypesList = ReturnType<typeof useJobTypes>;
