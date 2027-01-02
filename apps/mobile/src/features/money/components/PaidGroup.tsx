// The last customers who paid, for an owner who works alone (B1018, design/v4/servlex-look picture 65).
import { type PaidRead, paidRow } from "@jovi/shared";
import { GroupCard, JobRow } from "@jovi/ui";
import { t } from "../../../i18n";
import { ReadNote } from "../../shell";
import { money } from "../owner-balances";

export function PaidGroup({ paid, timeZone }: { paid: PaidRead; timeZone: string | undefined }) {
  const { data, onRetry } = paid;
  if (onRetry) {
    return (
      <ReadNote
        isError
        text={t("moneyAlone.failed")}
        line={t("moneyAlone.failedBody")}
        retry={{ label: t("money.retry"), onPress: onRetry }}
      />
    );
  }
  if (!data?.lately.length || !timeZone) return null;
  const look = { timeZone, now: new Date(), t };
  return (
    <GroupCard title={t("moneyAlone.lately")}>
      {data.lately.map((job) => {
        const { id, title, line, cents } = paidRow(job, look);
        return <JobRow key={id} title={title} line={line} amount={money(cents)} />;
      })}
    </GroupCard>
  );
}
