// The cards of the page "Customers who come back" (B465, design v4 web-returning-customers).
import type { ReturningCustomers } from "@jovi/shared";
import {
  BarList,
  ChartCard,
  ChartLegend,
  ColumnChart,
  RankTable,
  RunningChart,
  StatStrip,
} from "@jovi/ui/web";
import type { CallAgainPart } from "../hooks/use-call-again";
import {
  bestCustomersCard,
  comeBackTechsCard,
  comeBackTypesCard,
  customerNumberItems,
  keptFromPastCard,
  shareCard,
} from "../returning-customers";
import { CallAgainCard } from "./CallAgainCard";
import { CardsRow, HALVES, TOP_WIDTHS } from "./CardsRow";

type Props = { returning: ReturningCustomers };

function BestCustomersCard({ returning }: Props) {
  const best = bestCustomersCard(returning, new Date());
  if (!best) return null;
  return (
    <ChartCard {...best.head}>
      {best.rows.length > 0 ? (
        <RankTable columns={best.columns} rows={best.rows} nameOnTop />
      ) : null}
    </ChartCard>
  );
}

function RateCard({
  head,
  rows,
  top,
  note,
}: ReturnType<typeof comeBackTypesCard> & { note?: string }) {
  return (
    <ChartCard {...head} {...(note !== undefined && { note })}>
      {rows.length > 0 ? <BarList rows={rows} top={top} /> : null}
    </ChartCard>
  );
}

export function ReturningCards({ returning, callAgain }: Props & { callAgain: CallAgainPart }) {
  const { chart, ...kept } = keptFromPastCard(returning);
  const share = shareCard(returning);
  return (
    <>
      <CardsRow widths={TOP_WIDTHS}>
        <ChartCard tint {...kept}>
          <RunningChart {...chart} />
        </ChartCard>
        <ChartCard {...share.head} action={<ChartLegend items={share.legend} />}>
          <ColumnChart columns={share.columns} scale={[]} />
        </ChartCard>
      </CardsRow>
      <StatStrip items={customerNumberItems(returning)} divided />
      {callAgain.canSee ? (
        <CardsRow {...HALVES}>
          <CallAgainCard {...callAgain} isEarlier={!returning.isRunning} />
          {returning.bestCustomers ? <BestCustomersCard returning={returning} /> : null}
        </CardsRow>
      ) : null}
      <CardsRow {...HALVES}>
        <RateCard {...comeBackTypesCard(returning)} />
        <RateCard {...comeBackTechsCard(returning)} />
      </CardsRow>
    </>
  );
}
