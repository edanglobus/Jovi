// The last customers who paid, for an owner who works alone (B1018, design/v4/servlex-look picture 66).
import { type PaidRead, paidRow } from "@jovi/shared";
import { GroupCard, ListRow } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { Banner } from "../../ui";
import { amountText } from "../money";

export function PaidGroup({ paid, timeZone }: { paid: PaidRead; timeZone: string }) {
  const { data, onRetry } = paid;
  if (onRetry) {
    return (
      <Banner
        type="warning"
        title={t("moneyAlone.failed")}
        body={t("moneyAlone.failedBody")}
        action={{ label: t("ui.error.retry"), onPress: onRetry }}
      />
    );
  }
  if (!data?.lately.length) return null;
  const look = { timeZone, now: new Date(), t };
  return (
    <GroupCard title={t("moneyAlone.lately")}>
      {data.lately.map((job) => {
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
