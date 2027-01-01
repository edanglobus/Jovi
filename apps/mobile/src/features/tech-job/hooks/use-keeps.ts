// What the tech keeps from a job they have not closed (B962): the API's split of the price told, with no parts.
// Spec: agent-os/specs/2026-12-28-1400-servlex-look
import {
  type Cents,
  hasNoSplit,
  type JobStatus,
  type JobWork,
  previewJobClose,
} from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { api, valueOrThrow } from "../../auth";

const OPEN: readonly JobStatus[] = ["accepted", "on_the_way", "arrived"];

/** Null: no price, no split (an owner's own job), or not known yet. */
export function useKeeps({ job }: JobWork, status: JobStatus): Cents | null {
  const { id: jobId, businessId, quotedPriceCents: price, taxBasisPoints } = job;
  const keeps = useQuery({
    queryKey: ["jobKeeps", businessId, jobId, price, taxBasisPoints],
    enabled: price !== null && OPEN.includes(status),
    retry: false,
    queryFn: async () => {
      const { preview } = valueOrThrow(
        await api.call(previewJobClose, {
          params: { jobId },
          // How they pay moves who has the money, never what the tech keeps.
          body: {
            businessId,
            amountCents: price ?? 0,
            taxBasisPoints,
            parts: [],
            paymentMethod: "cash",
          },
        }),
      );
      return hasNoSplit(preview) ? null : (preview.techShareCents as Cents);
    },
  });
  return keeps.data ?? null;
}
