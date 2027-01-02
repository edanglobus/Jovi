// The last customers who paid, for an owner who works alone (B1018, design/v4/servlex-look picture 66).
import { type MoneyPaid, paidRow } from "@jovi/shared";
import { GroupCard, ListRow } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { amountText } from "../money";

export function PaidGroup({ paid, timeZone }: { paid: MoneyPaid | undefined; timeZone: string }) {
  if (!paid?.lately.length) return null;
  const look = { timeZone, now: new Date(), t };
  return (
    <GroupCard title={t("moneyAlone.lately")}>
      {paid.lately.map((job) => {
        const { id, title, line, cents } = paidRow(job, look);
        return (
          <ListRow
            key={id}
            isTight
            avatar={title}
            title={title}
            line={line}
            end={<span className="money-amount">{amountText(cents)}</span>}
          />
        );
      })}
    </GroupCard>
  );
}
