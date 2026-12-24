// The person's own other jobs of today (B352, design/v4/ux-review/phone-tech-today.png).
import { GroupCard, ListRow } from "@jovi/ui";
import { router } from "expo-router";
import { t } from "../../../i18n";
import type { techToday } from "../tech-today";

export function LaterJobs({ jobs }: { jobs: ReturnType<typeof techToday>["later"] }) {
  if (jobs.length === 0) return null;
  return (
    <GroupCard title={t("techToday.later")}>
      {jobs.map(({ id, title, line, href }) => (
        <ListRow key={id} title={title} line={line} onPress={() => router.push(href)} />
      ))}
    </GroupCard>
  );
}
