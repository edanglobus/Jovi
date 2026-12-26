// The job of another business a link opened (`/jobs?job=<id>&business=<id>`, B708), over the list of the
// business Jobs shows. Spec: agent-os/specs/2026-12-26-0800-other-business-notices
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { myBusinessesQuery, useBusinessDay } from "../../ui";
import { useJobPanel } from "./use-job-panel";
import { useLinkedRow } from "./use-linked-job";

/**
 * A panel of its own, never the list's with its business changed: that would drop its late failures.
 * Both null once the job closed: nothing is asked.
 */
export function useOtherJob(businessId: string | null, jobId: string | null) {
  // Kept after closing: a call that fails then still finds its banner.
  const [heldBusiness, setHeldBusiness] = useState(businessId);
  if (businessId !== null && businessId !== heldBusiness) setHeldBusiness(businessId);
  const day = useBusinessDay(businessId);
  const own = useLinkedRow(businessId, jobId);
  const panel = useJobPanel({
    businessId: businessId ?? heldBusiness,
    selectedId: jobId,
    // The panel waits for the zone: no time of it may show in another one.
    listed: day.timeZone === null ? undefined : own.row,
    listedAt: own.readAt,
    timeZone: day.timeZone,
  });
  const names = useQuery({ ...myBusinessesQuery, enabled: businessId !== null });
  const onRetryDay = day.zone === "failed" ? day.retry : null;
  const canRetry = !panel.openJob && (own.onRetry !== null || onRetryDay !== null);
  return {
    panel,
    timeZone: day.timeZone ?? "UTC",
    /** For the panel's words and links; no name while it isn't read. */
    otherBusiness:
      businessId === null
        ? undefined
        : {
            id: businessId,
            name: names.data?.businesses.find((one) => one.id === businessId)?.name ?? null,
          },
    /** The job didn't open: asks again for what failed; null while there is nothing to say. */
    onRetry: canRetry
      ? () => {
          own.onRetry?.();
          onRetryDay?.();
        }
      : null,
  };
}
