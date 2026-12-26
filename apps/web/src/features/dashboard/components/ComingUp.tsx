import type { Board } from "@jovi/shared";
import { GroupCard, ListRow } from "@jovi/ui/web";
import { t } from "../../../i18n";
import type { OpenTodayJob } from "../hooks/use-today-job";
import { comingUpCard } from "../today";

/** Taken jobs of later days, which the day's schedule does not have. No card with none. */
export function ComingUp({ board, onOpenJob }: { board: Board; onOpenJob: OpenTodayJob }) {
  const { rows, more } = comingUpCard(board);
  if (rows.length === 0) return null;
  return (
    <GroupCard
      title={t("dashboard.comingUp")}
      {...(more > 0 && { note: t("dashboard.needsYou.more", { count: more }) })}
    >
      {rows.map(({ id, title, line }) => (
        <ListRow key={id} title={title} line={line} onOpen={() => onOpenJob(id)} />
      ))}
    </GroupCard>
  );
}
