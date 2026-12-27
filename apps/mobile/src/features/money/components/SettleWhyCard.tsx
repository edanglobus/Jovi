// The jobs behind a settle-up, under its amount (B865). ../settle-why.ts says when they show.
import { GroupCard, ListRow } from "@jovi/ui";
import { t } from "../../../i18n";
import { useSignedIn } from "../../auth";
import { useBusinessTimeZone } from "../../shell";
import { useJobsToSettle } from "../hooks/use-jobs-to-settle";
import { settleWhy } from "../settle-why";

export function SettleWhyCard(props: { businessId: string; techId: string; balanceCents: number }) {
  const actions = useSignedIn()?.businesses[props.businessId] ?? [];
  // The list is only for who sees every balance.
  return actions.includes("balance.view_all") ? <Why {...props} actions={actions} /> : null;
}

function Why({
  businessId,
  techId,
  balanceCents,
  actions,
}: {
  businessId: string;
  techId: string;
  balanceCents: number;
  actions: readonly string[];
}) {
  const { query } = useJobsToSettle(businessId);
  const timeZone = useBusinessTimeZone(businessId);
  const look = { timeZone, now: new Date(), actions };
  const why = settleWhy(query.data, { techId, balanceCents }, look);
  if (!why) return null;
  return (
    <GroupCard
      title={t("money.owner.jobs", { count: why.count })}
      {...(why.more > 0 && { note: t("money.toSettle.more", { count: why.more }) })}
    >
      {why.jobs.map(({ id, title, line, amount }) => (
        <ListRow
          key={id}
          title={title}
          line={
            amount?.owes ? t("money.toSettle.pair", { first: line, second: amount.owes }) : line
          }
          amount={amount?.text}
        />
      ))}
    </GroupCard>
  );
}
