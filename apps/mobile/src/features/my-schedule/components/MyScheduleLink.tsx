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

/** The same row in the new look (B900). */
export function MyScheduleRow({ earlier }: { earlier: readonly ScheduleJob[] | undefined }) {
  const { title, line, href } = myScheduleRow(earlier);
  return (
    <StepGroup>
      <JobRow title={title} line={line ?? undefined} onPress={() => router.push(href)} />
    </StepGroup>
  );
}
