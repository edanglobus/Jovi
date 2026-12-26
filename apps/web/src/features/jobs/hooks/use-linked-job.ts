// The job a link opened (`/jobs?job=<id>`, B438). The list may not hold it: its row is then found by its
// number, which the detail read tells. Spec: agent-os/specs/2026-12-25-1900-owner-sees-added-by
import type { JobsTableRow } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useUnlessRefused } from "../../ui";
import { findJobRow } from "../api";
import { useJobDetail } from "./use-job-detail";

/** Opens a new job of the URL; once the page has another job or none open, the URL is left. */
export function useLinkedSelection(
  linked: string | null,
  selectedId: string | null,
  onSelect: (id: string | null) => void,
  onLeave: () => void,
) {
  const [shown, setShown] = useState(linked);
  if (shown !== linked) {
    setShown(linked);
    // Back in the browser closes it, but not a job picked since.
    if (linked !== null || selectedId === shown) onSelect(linked);
  }
  const movedOn = linked !== null && selectedId !== linked;
  useEffect(() => {
    if (movedOn) onLeave();
  }, [movedOn, onLeave]);
}

type LinkedRow = {
  row: JobsTableRow | undefined;
  /** When `row` was read. */
  readAt: number;
  /** Set when the job is gone or can't be read. */
  onRetry: (() => void) | null;
};

/** The open linked job's own row; `jobId` is null when none is open or the list holds it. */
export function useLinkedRow(businessId: string | null, jobId: string | null): LinkedRow {
  // The panel's own read: one request for both.
  const detail = useJobDetail(businessId, jobId);
  const number = detail.state === "ready" ? detail.job.number : null;
  const query = useQuery({
    queryKey: ["jobs", "linked", businessId, jobId, number],
    queryFn: ({ signal }) =>
      findJobRow(businessId as string, jobId as string, { number: number as number }, signal),
    enabled: businessId !== null && jobId !== null && number !== null,
    staleTime: 0,
    // The customer's name and address leave memory with the panel.
    gcTime: 0,
  });
  const row = useUnlessRefused(query, `${businessId} ${jobId}`) ?? undefined;
  const rowFailed = query.isError || query.data === null;
  const onRowRetry = rowFailed ? () => void query.refetch() : null;
  return {
    row,
    readAt: query.dataUpdatedAt,
    onRetry: detail.state === "error" ? detail.onRetry : onRowRetry,
  };
}
