// What the sheet reads (B377): the free techs, the job, and who takes no offers.
// Spec: agent-os/specs/2026-12-23-1046-who-should-take-it
import {
  type ApiClient,
  type FreeTechs,
  getFreeTechs,
  getJobDetail,
  type JobDetail,
  listUnavailableTechs,
  valueOrThrow,
} from "@jovi/shared";
import { queryOptions } from "@tanstack/react-query";
import { isHeld, isUnderway } from "./routes";

export interface WhoRead {
  free: FreeTechs;
  job: JobDetail;
  /** Techs who take no offers; empty when that list failed, so the rows show with no mark. */
  unavailableIds: string[];
}

export const whoReadOptions = (options: {
  call: ApiClient["call"];
  businessId: string;
  jobId: string;
  canOpen: boolean;
}) => {
  const { call, businessId, jobId, canOpen } = options;
  return queryOptions({
    queryKey: ["whoTakesIt", businessId, jobId],
    enabled: canOpen,
    queryFn: async (): Promise<WhoRead> => {
      const input = { params: { jobId }, query: { businessId } };
      const [free, detail, unavailable] = await Promise.all([
        call(getFreeTechs, input),
        call(getJobDetail, input),
        call(listUnavailableTechs, { query: { businessId } }),
      ]);
      return {
        free: valueOrThrow(free),
        job: valueOrThrow(detail).job,
        unavailableIds: unavailable.ok ? unavailable.value.techIds : [],
      };
    },
    // Who is free changes by the minute, and the names leave memory once the sheet closes.
    staleTime: 0,
    gcTime: 0,
  });
};

/** Who has the job, and how far they are. */
export type Holder = Pick<JobDetail, "status" | "techId">;

/** Right before a move, from what the person saw when they pressed: "ask", the tech went on since then, so
 * they say yes to that too; "changed", the tech lost the job. */
export function moveCheck(seen: Holder | null, now: Holder): "go" | "ask" | "changed" {
  if (!isHeld(now.status) || now.techId !== seen?.techId) return "changed";
  return now.status !== seen.status && isUnderway(now.status) ? "ask" : "go";
}
