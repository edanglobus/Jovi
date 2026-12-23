// The open job's row (B321). It stays while its panel is open, also when a view or filter drops it
// from the list (a closed job leaves In progress): then, or when the detail has another status, its
// detail and saved money keep it current.
import type { JobDetail, JobListItem } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { readJobMoney } from "../api";
import type { JobDetailView } from "./use-job-detail";

/** The held row with what the detail says now. */
const current = (row: JobListItem, job: JobDetail): JobListItem => ({
  ...row,
  status: job.status,
  urgent: job.urgent,
  jobType: { name: job.jobType.name, icon: job.jobType.icon },
  techId: job.techId,
  techName: job.techName,
  start: job.scheduledAt ?? row.start,
  closedAt: job.timeline.findLast((step) => step.toStatus === "done")?.at ?? row.closedAt,
});

export function useOpenJob(
  businessId: string | null,
  selectedId: string | null,
  listed: JobListItem | undefined,
  detail: JobDetailView,
): JobListItem | undefined {
  const [held, setHeld] = useState<JobListItem | undefined>(undefined);
  const row = listed ?? (held?.id === selectedId ? held : undefined);
  // Set during render; a closed panel drops the row from memory.
  if (row !== held) setHeld(row);

  const ready = detail.state === "ready" ? detail.job : null;
  // The row may be older than the detail: then the detail says how the job is now.
  const job = ready !== null && ready.status !== listed?.status ? ready : null;
  const money = useQuery({
    queryKey: ["jobs", "money", businessId, selectedId],
    queryFn: () => readJobMoney(businessId as string, selectedId as string),
    enabled: businessId !== null && row !== undefined && job?.status === "done",
    staleTime: 0,
    gcTime: 0,
  });
  // Refused: the customer's name leaves the panel, as their phone and address do.
  if (row && detail.state === "error" && detail.refused) return { ...row, customerName: null };
  if (row === undefined || job === null) return row;
  const { amountCents, paymentMethod } = money.data ?? row;
  return { ...current(row, job), amountCents, paymentMethod };
}
