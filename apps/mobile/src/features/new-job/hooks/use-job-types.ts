import { listJobTypes } from "@jovi/shared";
import { skipToken, useQuery } from "@tanstack/react-query";
import { api, valueOrThrow } from "../../auth";
import { jobTypesOptions } from "../job-types-read";

/** The business's job types for the tiles (GET /v1/job-types), held 5 minutes (B179). null: no business yet. */
export function useJobTypes(businessId: string | null) {
  return useQuery({
    ...jobTypesOptions(businessId ?? ""),
    queryFn: businessId
      ? async () => valueOrThrow(await api.call(listJobTypes, { query: { businessId } })).jobTypes
      : skipToken,
  });
}
