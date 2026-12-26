// The job open in the side panel of the calendar (B504) and Today (B623). The panel needs the job's
// row, which these pages do not have: it is read from the Jobs table on the press, then as often as the calendar.
import { codeOf } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { isRefused, type JobPanelView, useJobPanel } from "../../jobs";
import { useReturnFocus, useVisible, useWasRefused } from "../../ui";
import { readJobRow, type SideJob } from "../api";
import { CALENDAR, refreshEvery } from "../calendar";

export interface CalendarJobView {
  /** The pressed job; null when none is open. */
  job: SideJob | null;
  /** The business's, kept while another day or week loads; null when no job is open. */
  timeZone: string | null;
  panel: JobPanelView;
  /** Its row could not be read, or the job moved away. */
  isError: boolean;
  /** The job or its row is no longer theirs to read: nothing of it may show (B733). */
  isRefused: boolean;
  onOpen: (job: SideJob) => void;
  onClose: () => void;
  /** Another drawer takes its place: the focus is that one's, not the pressed job's. */
  onReplace: () => void;
  onRetry: () => void;
  returnTo: () => HTMLElement | null;
}

/** The page's jobs as last read, the same objects until they are read again. */
export type SideJobs = { timeZone: string; jobs: readonly SideJob[] };

type Held = { job: SideJob; timeZone: string; businessId: string };

export function useCalendarJob(
  /** Null closes the panel for good. */
  businessId: string | null,
  /** Undefined while it loads: the open job stays. */
  calendar: SideJobs | undefined,
  /** The page may not show its jobs: closes it for good too, but a close on its way still says it worked (B700). */
  isHidden: boolean,
): CalendarJobView {
  const [held, setHeld] = useState<Held | null>(null);
  const visible = useVisible();
  const open = held && !isHidden && held.businessId === businessId ? held : null;
  if (held && !open) setHeld(null);
  // The job as the calendar has it now: its row is found by its start, which may move.
  const fresh = calendar?.jobs.find((one) => one.id === open?.job.id);
  if (open && calendar && fresh && fresh !== open.job) {
    setHeld({ ...open, job: fresh, timeZone: calendar.timeZone });
  }
  const job = open?.job ?? null;
  const timeZone = open?.timeZone ?? null;
  const row = useQuery({
    queryKey: ["jobs", CALENDAR, businessId, "row", job?.id],
    queryFn: ({ signal }) => readJobRow(businessId as string, job as SideJob, signal),
    enabled: job !== null,
    refetchInterval: ({ state }) => refreshEvery({ visible, errorCode: codeOf(state.error) }),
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
  const isRowRefused = useWasRefused(row, `${businessId} ${job?.id}`);
  const focus = useReturnFocus(job?.id ?? null);
  return {
    job,
    timeZone,
    panel,
    isError:
      row.isError ||
      row.data === null ||
      (isRefused(panel.detail) && panel.detail.state === "error"),
    isRefused: isRowRefused || isRefused(panel.detail),
    onOpen: (next) => {
      if (businessId === null || !calendar) return;
      focus.remember(next.id);
      setHeld({ job: next, timeZone: calendar.timeZone, businessId });
    },
    onClose: () => {
      focus.closing();
      setHeld(null);
    },
    onReplace: () => setHeld(null),
    onRetry: () => {
      void row.refetch();
      if (panel.detail.state === "error") panel.detail.onRetry();
    },
    returnTo: focus.returnTo,
  };
}
