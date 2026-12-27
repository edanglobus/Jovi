// The cards of one tech's page (B460, design v4 web-one-tech), under the month's numbers. No row is a
// link: Jobs can't open exactly these jobs.
import { type Cents, firstNameOf, formatMoney, type OwnerInsights } from "@jovi/shared";
import { BarList, ChartCard, RankTable, TextLink } from "@jovi/ui/web";
import { personName, t } from "../../../i18n";
import { moneySettleHref } from "../../money";
import { AppLink } from "../../ui";
import { areasCard, paymentsCard, sameJobCard, techJobTypes } from "../owner";
import { CardsRow } from "./CardsRow";

type Props = {
  insights: OwnerInsights;
  businessId: string;
  /** Below 0: the tech owes the business; null shows no line. */
  balanceCents: number | null;
};

function SameJobCard({ insights }: { insights: OwnerInsights }) {
  const card = sameJobCard(insights);
  if (!card) return null;
  return (
    <ChartCard {...card.head} note={card.note}>
      <RankTable columns={card.columns} rows={card.rows} />
    </ChartCard>
  );
}

/** "Dani owes you $310.00 now" and Settle up, which opens his step on Money and sends nothing. */
function techBalance({ insights, businessId, balanceCents }: Props) {
  const { tech } = insights;
  if (!tech || balanceCents === null) return null;
  const href = moneySettleHref(businessId, tech.techId);
  const settleUp = t("insights.settleUp");
  return {
    line: t(balanceCents < 0 ? "insights.techOwesYou" : "insights.youOweTech", {
      name: firstNameOf(tech.name) || personName(tech.name),
      amount: formatMoney(Math.abs(balanceCents) as Cents, "en-US"),
    }),
    settleUp: (
      <TextLink href={href} render={<AppLink href={href}>{settleUp}</AppLink>}>
        {settleUp}
      </TextLink>
    ),
  };
}

/** The balance alone, in a month with no job: it is of all time. */
export function TechBalanceCard(props: Props) {
  const balance = techBalance(props);
  return balance ? <ChartCard title={balance.line} action={balance.settleUp} /> : null;
}

export function TechCards(props: Props) {
  const { insights } = props;
  const balance = techBalance(props);
  const types = techJobTypes(insights);
  const areas = areasCard(insights);
  // "No area" alone says nothing.
  const isAreaKnown = insights.areas.rows.some((row) => row.area !== null);
  const payments = paymentsCard(insights);
  return (
    <>
      <CardsRow minWidth={420}>
        <SameJobCard insights={insights} />
        <ChartCard {...types.head}>
          <BarList rows={types.rows} top={types.top} />
        </ChartCard>
      </CardsRow>
      <CardsRow minWidth={420}>
        {isAreaKnown ? (
          <ChartCard {...areas.head}>
            <BarList rows={areas.rows} top={areas.top} />
          </ChartCard>
        ) : null}
        <ChartCard
          {...payments.head}
          {...(balance && { note: balance.line, noteAction: balance.settleUp })}
        >
          <BarList rows={payments.rows} />
        </ChartCard>
      </CardsRow>
    </>
  );
}
