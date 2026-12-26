// The person's own other jobs: the rest of today (B352, design/v4/ux-review/phone-tech-today.png), then
// the days after it (B762).
import { GroupCard, ListRow } from "@jovi/ui";
import { router } from "expo-router";
import { t } from "../../../i18n";
import type { techToday } from "../tech-today";

type Day = ReturnType<typeof techToday>;

/** `day` undefined: not read yet. */
export function LaterJobs({ day }: { day: Day | undefined }) {
  if (!day) return null;
  return (
    <>
      <JobsCard title={t("techToday.later")} jobs={day.later} />
      <JobsCard title={t("techToday.comingUp")} jobs={day.comingUp} />
    </>
  );
}

function JobsCard({ title: name, jobs }: { title: string; jobs: Day["later"] }) {
  if (jobs.length === 0) return null;
  return (
    <GroupCard title={name}>
      {jobs.map(({ id, title, line, href }) => (
        <ListRow key={id} title={title} line={line} onPress={() => router.push(href)} />
      ))}
    </GroupCard>
  );
}
