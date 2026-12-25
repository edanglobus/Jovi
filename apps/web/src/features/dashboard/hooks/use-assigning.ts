// The job whose Assign drawer is open on Today (B346).
import type { BoardJob } from "@jovi/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useLateAssigns } from "../../jobs";
import { useReturnFocus } from "../../ui";

export function useAssigning(
  /** Null while Today shows no rows to assign: it closes the panel for good. */
  businessId: string | null,
  canAssign: boolean,
) {
  const client = useQueryClient();
  const [open, setOpen] = useState<{ job: BoardJob; businessId: string } | null>(null);
  // A business change or a lost right closes it for good: coming back does not open it again.
  const shown = open && canAssign && open.businessId === businessId ? open : null;
  if (open && !shown) setOpen(null);
  const openId = shown?.job.id ?? null;
  const focus = useReturnFocus(openId);
  // Null: a drawer opened again on the job did not send it, so only the page can say it.
  const late = useLateAssigns(businessId, null);
  return {
    late: late.late,
    onLate: late.add,
    job: shown?.job ?? null,
    onOpen: (job: BoardJob) => {
      if (businessId === null) return;
      late.drop(job.id);
      focus.remember(job.id);
      setOpen({ job, businessId });
    },
    // By job: a late answer of a closed drawer must not close the one open now.
    onClose: (jobId: string) => {
      if (jobId === openId) focus.closing();
      setOpen((now) => (now?.job.id === jobId ? null : now));
    },
    /** A job's panel takes its place, and the focus. */
    onReplace: () => setOpen(null),
    returnTo: focus.returnTo,
    onChanged: () => void client.invalidateQueries({ queryKey: ["dashboard"] }),
  };
}
