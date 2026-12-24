// The "My schedule" row on Today, for someone who works jobs in a business (B138, B352).
import type { ScheduleJob } from "@jovi/shared";
import { GroupCard, ListRow } from "@jovi/ui";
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
