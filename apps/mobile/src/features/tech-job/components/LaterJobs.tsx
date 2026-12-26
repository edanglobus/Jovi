// The person's own other jobs: the rest of today (B352, design/v4/ux-review/phone-tech-today.png), then
// the days after it (B762).
import { GroupCard, ListRow } from "@jovi/ui";
import { router } from "expo-router";
import { t } from "../../../i18n";
import { DoNowButton, type NowJob } from "../../do-now";
import type { techToday } from "../tech-today";

type Day = ReturnType<typeof techToday>;

type OnDoNow = (job: NowJob) => void;

/** `day` undefined: not read yet. */
export function LaterJobs({ day, onDoNow }: { day: Day | undefined; onDoNow: OnDoNow }) {
  if (!day) return null;
  return (
    <>
      <JobsCard title={t("techToday.later")} jobs={day.later} onDoNow={onDoNow} />
      <JobsCard title={t("techToday.comingUp")} jobs={day.comingUp} onDoNow={onDoNow} />
    </>
  );
}

function JobsCard({
  title: name,
  jobs,
  onDoNow,
}: {
  title: string;
  jobs: Day["later"];
  onDoNow: OnDoNow;
}) {
  if (jobs.length === 0) return null;
  return (
    <GroupCard title={name}>
      {jobs.map(({ id, title, line, href, now }) => (
        <ListRow
          key={id}
          title={title}
          line={line}
          onPress={() => router.push(href)}
          end={now ? <DoNowButton job={now} onPress={onDoNow} /> : undefined}
        />
      ))}
    </GroupCard>
  );
}
