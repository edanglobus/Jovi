// Customers who didn't pay, by name on Money itself (B958, design/v4/servlex-look picture 27), each with Mark paid.
import { type JobsToSettle, unpaidJobs } from "@jovi/shared";
import { GroupCard, JobRow } from "@jovi/ui";
import { t } from "../../../i18n";
import { type SettleLook, type ToPay, unpaidJobRow } from "../jobs-to-settle";

/** The others are in the jobs to settle. */
const SHOWN = 5;

export function UnpaidGroup({
  list,
  look,
  canSend,
  onMarkPaid,
  onAll,
}: {
  list: JobsToSettle | undefined;
  look: SettleLook;
  canSend: boolean;
  onMarkPaid: (toPay: ToPay) => void;
  onAll: () => void;
}) {
  const { jobs, count } = unpaidJobs(list);
  if (jobs.length === 0) return null;
  const rest = count - Math.min(jobs.length, SHOWN);
  return (
    <GroupCard title={t("money.customersDidntPay")}>
      {jobs.slice(0, SHOWN).map((job) => {
        const { id, title, line, isLate, amount, toPay } = unpaidJobRow(job, look);
        return (
          <JobRow
            key={id}
            title={title}
            line={line}
            lineColor={isLate ? "late" : undefined}
            amount={amount}
            action={
              toPay
                ? {
                    label: t("money.markPaid.button"),
                    spoken: t("money.markPaid.for", { name: title }),
                    disabled: !canSend,
                    onPress: () => onMarkPaid(toPay),
                  }
                : undefined
            }
          />
        );
      })}
      {rest > 0 ? (
        <JobRow title={t("money.toSettle.showMore", { count: rest })} hasArrow onPress={onAll} />
      ) : null}
    </GroupCard>
  );
}
