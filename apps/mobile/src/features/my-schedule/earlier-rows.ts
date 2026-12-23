// The "before today" rows held in memory (B88), apart from the saved copy: a job that left the
// tech goes from them too. Spec: agent-os/specs/2026-12-23-0008-contact-ends-at-close (B433)
import type { JobListItem } from "@jovi/shared";
import type { QueryClient } from "@tanstack/react-query";

const SCHEDULE_KEY = ["mySchedule"];
const EARLIER_KEY = [...SCHEDULE_KEY, "earlier"];

/** One person's read of the rows before `to`. */
export const earlierRowsKey = (userId: string | undefined, to: string | undefined) => [
  ...EARLIER_KEY,
  userId,
  to,
];

/**
 * The API took the job's close or hand back: its row goes, a read on its way brings nothing back,
 * and My schedule reads again. With no network the other rows stay.
 */
export async function dropEarlierRow(
  queryClient: QueryClient,
  businessId: string,
  jobId: string,
): Promise<void> {
  await queryClient.cancelQueries({ queryKey: EARLIER_KEY });
  queryClient.setQueriesData<JobListItem[]>({ queryKey: EARLIER_KEY }, (rows) =>
    rows?.filter((row) => row.businessId !== businessId || row.id !== jobId),
  );
  // Not awaited: the next step must not stay busy for a slow read.
  void queryClient.invalidateQueries({ queryKey: SCHEDULE_KEY });
}
