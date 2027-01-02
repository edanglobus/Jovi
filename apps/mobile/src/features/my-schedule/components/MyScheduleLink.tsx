// The "My schedule" row on Today, for someone who works jobs in a business (B138, B352).
import type { ScheduleJob } from "@jovi/shared";
import { GroupCard, JobRow, ListRow, StepGroup } from "@jovi/ui";
import { router } from "expo-router";
import { myScheduleRow } from "../schedule";

export function MyScheduleLink({ earlier }: { earlier: readonly ScheduleJob[] | undefined }) {
  const { title, line, href } = myScheduleRow(earlier);
  return (
    <GroupCard>
      <ListRow
        icon="calendar"
        title={title}
        line={line ?? undefined}
        onPress={() => router.push(href)}
      />
    </GroupCard>
  );
}

/** In the new look My schedule is on the bar or in More (B997), so this says only that old jobs are still open. */
export function MyScheduleRow({ earlier }: { earlier: readonly ScheduleJob[] | undefined }) {
  const { title, line, href } = myScheduleRow(earlier);
  if (!line) return null;
  return (
    <StepGroup>
      <JobRow title={title} line={line} onPress={() => router.push(href)} />
    </StepGroup>
  );
}
