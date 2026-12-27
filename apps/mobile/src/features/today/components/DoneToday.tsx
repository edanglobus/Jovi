// The jobs a tech closed today and what each one paid them (B864).
import { type Cents, formatMoney } from "@jovi/shared";
import { GroupCard, ListRow } from "@jovi/ui";
import { t } from "../../../i18n";
import type { EarnedToday } from "../../insights";
import { timeText } from "../../job-words";

const money = (cents: number) => formatMoney(cents as Cents);

export function DoneToday({
  earned: { earningsCents, jobs },
  isSumShown,
}: {
  earned: EarnedToday;
  /** The sum is on the page already. */
  isSumShown: boolean;
}) {
  if (jobs.length === 0) return null;
  return (
    <GroupCard
      title={t("today.done")}
      {...(isSumShown
        ? { count: String(jobs.length) }
        : { line: t("today.earned"), amount: money(earningsCents) })}
    >
      {jobs.map((job) => (
        <ListRow
          key={job.jobId}
          title={job.jobTypeName}
          line={t("today.closedAt", { time: timeText(job.closedAt, job.timeZone) })}
          amount={money(job.earningsCents)}
        />
      ))}
    </GroupCard>
  );
}
