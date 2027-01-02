// The last customers who paid, for an owner who works alone (B1018, design/v4/servlex-look picture 65).
import { type MoneyPaid, paidRow } from "@jovi/shared";
import { GroupCard, JobRow } from "@jovi/ui";
import { t } from "../../../i18n";
import { money } from "../owner-balances";

export function PaidGroup({
  paid,
  timeZone,
}: {
  paid: MoneyPaid | undefined;
  timeZone: string | undefined;
}) {
  if (!paid?.lately.length || !timeZone) return null;
  const look = { timeZone, now: new Date(), t };
  return (
    <GroupCard title={t("moneyAlone.lately")}>
      {paid.lately.map((job) => {
        const { id, title, line, cents } = paidRow(job, look);
        return <JobRow key={id} title={title} line={line} amount={money(cents)} />;
      })}
    </GroupCard>
  );
}
