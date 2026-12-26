import type { Board } from "@jovi/shared";
import { GroupCard, ListRow } from "@jovi/ui/web";
import { t } from "../../../i18n";
import type { OpenTodayJob } from "../hooks/use-today-job";
import { comingUpCard, type NowJob, type NowRights } from "../today";
import { DoNowButton } from "./DoNow";

/** Taken jobs of later days, which the day's schedule does not have. No card with none. */
export function ComingUp({
  board,
  rights,
  onOpenJob,
  onDoNow,
}: {
  board: Board;
  rights: NowRights;
  onOpenJob: OpenTodayJob;
  onDoNow: (job: NowJob) => void;
}) {
  const { rows, more } = comingUpCard(board, rights);
  if (rows.length === 0) return null;
  return (
    <GroupCard
      title={t("dashboard.comingUp")}
      {...(more > 0 && { note: t("dashboard.needsYou.more", { count: more }) })}
    >
      {rows.map(({ id, title, line, now }) => (
        <ListRow
          key={id}
          title={title}
          line={line}
          onOpen={() => onOpenJob(id)}
          end={now ? <DoNowButton job={now} onPress={onDoNow} /> : undefined}
        />
      ))}
    </GroupCard>
  );
}
