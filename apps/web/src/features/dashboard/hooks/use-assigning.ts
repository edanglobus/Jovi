// The job whose Assign drawer is open on Today (B346).
import type { BoardJob } from "@jovi/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

export function useAssigning(businessId: string | null, canAssign: boolean) {
  const client = useQueryClient();
  const [open, setOpen] = useState<{ job: BoardJob; businessId: string } | null>(null);
  // A business change or a lost right closes it for good: coming back does not open it again.
  const shown = open && canAssign && open.businessId === businessId ? open : null;
  if (open && !shown) setOpen(null);
  return {
    job: shown?.job ?? null,
    onOpen: (job: BoardJob) => {
      if (businessId !== null) setOpen({ job, businessId });
    },
    // By job: a late answer of a closed drawer must not close the one open now.
    onClose: (jobId: string) => setOpen((now) => (now?.job.id === jobId ? null : now)),
    onChanged: () => void client.invalidateQueries({ queryKey: ["dashboard"] }),
  };
}
