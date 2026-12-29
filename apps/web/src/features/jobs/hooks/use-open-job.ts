// The open job's row (B321). It stays while its panel is open, also when a view or filter drops it
// from the list (a closed job leaves In progress): then, or when the detail read later has another
// status, its detail and saved money keep it current.
import { type JobDetail, type JobListItem, shownStart } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { readJobMoney } from "../api";
import type { JobDetailView } from "./use-job-detail";

/** The held row with what the detail says now. */
function current(
  { plannedStart: _, ...row }: JobListItem,
  job: JobDetail,
  timeZone: string | null,
): JobListItem {
  const closedAt = job.timeline.findLast((step) => step.toStatus === "done")?.at ?? row.closedAt;
  const planned = job.scheduledAt ?? row.start;
  const shown =
    timeZone === null
      ? { start: planned }
      : shownStart({ status: job.status, plannedStart: planned, closedAt }, timeZone);
  return {
    ...row,
    status: job.status,
    urgent: job.urgent,
    jobType: { name: job.jobType.name, icon: job.jobType.icon },
    techId: job.techId,
    techName: job.techName,
    notPaid: job.notPaid ?? null,
    // A job for now was planned for no day.
    ...(job.scheduledAt === null ? { start: shown.start } : shown),
    closedAt,
  };
}

/** The row on screen, and when it was read as it is now. */
type Held = { row: JobListItem; readAt: number };

/** `listedAt`: when the page's list was last read. */
export function useOpenJob(
  businessId: string | null,
  selectedId: string | null,
  listed: JobListItem | undefined,
  listedAt: number,
  detail: JobDetailView,
  timeZone: string | null,
): JobListItem | undefined {
  const [held, setHeld] = useState<Held | undefined>(undefined);
  const row = listed ?? (held?.row.id === selectedId ? held.row : undefined);
  // The same object is the same read: a next page of the list makes no row newer.
  const now = row && (row === held?.row ? held : { row, readAt: listedAt });
  // Set during render; a closed panel drops the row from memory.
  if (now !== held) setHeld(now);

  // Of two statuses the later read is right.
  const isNewer =
    listed !== undefined && detail.state === "ready" && (now?.readAt ?? 0) > detail.readAt;
  const job =
    detail.state === "ready" && !isNewer && detail.job.status !== listed?.status
      ? detail.job
      : null;
  const money = useQuery({
    queryKey: ["jobs", "money", businessId, selectedId],
    queryFn: () => readJobMoney(businessId as string, selectedId as string),
    enabled:
      businessId !== null &&
      row !== undefined &&
      job?.status === "done" &&
      !job.imported &&
      !job.notPaid,
    staleTime: 0,
    gcTime: 0,
  });
  if (row === undefined || job === null) return row;
  const { amountCents, paymentMethod } = money.data ?? row;
  return { ...current(row, job, timeZone), amountCents, paymentMethod };
}
