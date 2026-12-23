// The calendar's job open in the side panel (B504). The panel needs the job's row, which the
// calendar does not have: it is read from the Jobs table on the press.
import type { CalendarJob } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { type JobPanelView, useJobPanel } from "../../jobs";
import { useReturnFocus } from "../../ui";
import { readJobRow } from "../api";
import { CALENDAR } from "../calendar";

export interface CalendarJobView {
  /** The pressed job; null when none is open. */
  job: CalendarJob | null;
  panel: JobPanelView;
  /** Its row could not be read, or the job moved away. */
  isError: boolean;
  onOpen: (job: CalendarJob) => void;
  onClose: () => void;
  /** Another drawer takes its place: the focus is that one's, not the pressed job's. */
  onReplace: () => void;
  onRetry: () => void;
  returnTo: () => HTMLElement | null;
}

export function useCalendarJob(
  /** Null closes the panel for good: no access, or a calendar that must not show. */
  businessId: string | null,
  timeZone: string | null,
): CalendarJobView {
  const [held, setHeld] = useState<{ job: CalendarJob; businessId: string } | null>(null);
  const open = held && held.businessId === businessId ? held : null;
  if (held && !open) setHeld(null);
  const job = open?.job ?? null;
  const row = useQuery({
    queryKey: ["jobs", CALENDAR, businessId, "row", job?.id],
    queryFn: () => readJobRow(businessId as string, job as CalendarJob),
    enabled: job !== null,
    staleTime: 0,
    // Customer names leave memory once the panel closes.
    gcTime: 0,
  });
  const panel = useJobPanel({
    businessId,
    selectedId: job?.id ?? null,
    listed: row.data ?? undefined,
    listedAt: row.dataUpdatedAt,
    timeZone,
  });
  const focus = useReturnFocus(job?.id ?? null);
  return {
    job,
    panel,
    isError: row.isError || row.data === null,
    onOpen: (next) => {
      if (businessId === null) return;
      focus.remember(next.id);
      setHeld({ job: next, businessId });
    },
    onClose: () => {
      focus.closing();
      setHeld(null);
    },
    onReplace: () => setHeld(null),
    onRetry: () => void row.refetch(),
    returnTo: focus.returnTo,
  };
}
