// The top of both pages (B460): the money kept, where it went, and the four numbers.
import type { OwnerInsights } from "@jovi/shared";
import { ChartCard, ChartLegend, ColumnChart, RunningChart, StatStrip } from "@jovi/ui/web";
import { AppLink } from "../../ui";
import { keptCard, moneyWent, numberItems } from "../owner";
import { CardsRow, TOP_WIDTHS } from "./CardsRow";

/** The charts and lists give it each row's own href. */
export const rowLink = <AppLink href="">{null}</AppLink>;

export function MonthCards({ insights }: { insights: OwnerInsights }) {
  const { chart, ...kept } = keptCard(insights);
  const went = moneyWent(insights);
  return (
    <>
      <CardsRow widths={TOP_WIDTHS}>
        <ChartCard tint {...kept}>
          <RunningChart {...chart} />
        </ChartCard>
        <ChartCard {...went.head} action={<ChartLegend items={went.legend} />}>
          <ColumnChart columns={went.columns} scale={went.scale} render={rowLink} />
        </ChartCard>
      </CardsRow>
      <StatStrip items={numberItems(insights)} />
    </>
  );
}
