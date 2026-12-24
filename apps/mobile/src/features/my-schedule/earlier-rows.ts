// The schedule and its "before today" rows (B88) held in memory, apart from the saved copy: a job that
// left the tech goes from them too. Spec: agent-os/specs/2026-12-23-0008-contact-ends-at-close (B433)
import { isRefused, type JobListItem, type MySchedule, type Refused } from "@jovi/shared";
import type { QueryClient } from "@tanstack/react-query";
import type { Read } from "./saved-reads";
import { scheduleKey } from "./schedule-read";

/** The schedule's own key is with the person only; longer ones hold rows or one job. */
const SCHEDULE_PARTS = scheduleKey.length + 1;
const EARLIER_KEY = [...scheduleKey, "earlier"];

/** One person's read of the rows before `to`. */
export const earlierRowsKey = (userId: string | undefined, to: string | undefined) => [
  ...EARLIER_KEY,
  userId,
  to,
];

interface Row {
  id: string;
  businessId: string;
  status: JobListItem["status"];
}

/**
 * Changes the held rows at once: a read on its way brings nothing back, and both read again. With no
 * network the other rows stay.
 */
async function changeHeld(
  queryClient: QueryClient,
  change: <T extends Row>(rows: T[]) => T[],
): Promise<void> {
  await queryClient.cancelQueries({ queryKey: scheduleKey });
  queryClient.setQueriesData<JobListItem[]>(
    { queryKey: EARLIER_KEY },
    (rows) => rows && change(rows),
  );
  // Today keeps the schedule in memory under the job and close pages (B352).
  queryClient.setQueriesData<Read<MySchedule> | Refused>(
    { queryKey: scheduleKey, predicate: ({ queryKey }) => queryKey.length === SCHEDULE_PARTS },
    (held) =>
      held === undefined || isRefused(held)
        ? held
        : { ...held, value: { ...held.value, jobs: change(held.value.jobs) } },
  );
  // Not awaited: the next step must not stay busy for a slow read.
  void queryClient.invalidateQueries({ queryKey: scheduleKey });
}

/** The API took the job's close or hand back: its row goes. */
export const dropEarlierRow = (
  queryClient: QueryClient,
  businessId: string,
  jobId: string,
): Promise<void> =>
  changeHeld(queryClient, (rows) =>
    rows.filter((row) => row.businessId !== businessId || row.id !== jobId),
  );

/** The API took the job's move: its row shows where the tech is now. */
export const showMovedRow = (
  queryClient: QueryClient,
  { businessId, id, status }: Row,
): Promise<void> =>
  changeHeld(queryClient, (rows) =>
    rows.map((row) => (row.businessId === businessId && row.id === id ? { ...row, status } : row)),
  );
