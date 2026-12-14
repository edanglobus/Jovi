import { listJobTypes } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { api } from "../../auth";
import { valueOrThrow } from "../api-error";

/** The business's job types for the tiles (GET /v1/job-types). */
export function useJobTypes(businessId: string) {
  return useQuery({
    queryKey: ["jobTypes", businessId],
    queryFn: async () =>
      valueOrThrow(await api.call(listJobTypes, { query: { businessId } })).jobTypes,
  });
}
