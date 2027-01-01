// The cards of the whole business (B460, design v4 web-insights), under the month's numbers.
import type { OwnerInsights } from "@jovi/shared";
import {
  BarList,
  ButtonLink,
  ChartCard,
  HeatGrid,
  HeatLegend,
  RankTable,
  SplitBar,
  TextLink,
} from "@jovi/ui/web";
import { t } from "../../../i18n";
import { useUserId } from "../../auth";
import { AppLink } from "../../ui";
import {
  areasCard,
  busyCard,
  gotAwayCard,
  jobTypesCard,
  leadSourcesCard,
  paymentsCard,
  techsCard,
} from "../owner";
import { CardsRow, HALVES } from "./CardsRow";
import { rowLink } from "./MonthCards";

type Props = { insights: OwnerInsights };
/** `canSettle`: Money shows this business, so Settle up can open it. */
type PaidProps = Props & { canSettle: boolean };

function JobTypesCard({ insights }: Props) {
  const { head, columns, rows } = jobTypesCard(insights);
  return (
    <ChartCard {...head}>
      <RankTable columns={columns} rows={rows} render={rowLink} />
    </ChartCard>
  );
}

function TechsCard({ insights }: Props) {
  const card = techsCard(insights, useUserId());
  if (!card) return null;
  return (
    <ChartCard {...card.head} note={t("insights.techsNote")}>
      <RankTable columns={card.columns} rows={card.rows} render={rowLink} />
    </ChartCard>
  );
}

function BusyHoursCard({ insights }: Props) {
  const { head, note, columns, rows } = busyCard(insights);
  return (
    <ChartCard
      {...head}
      note={note}
      action={<HeatLegend from={t("insights.quiet")} to={t("insights.busy")} />}
    >
      <HeatGrid columns={columns} rows={rows} />
    </ChartCard>
  );
}

function GotAwayCard({ insights }: Props) {
  const { head, rows, note, see } = gotAwayCard(insights);
  return (
    <ChartCard
      {...head}
      {...(note !== null && { note })}
      {...(see && {
        noteAction: (
          <ButtonLink
            href={see.href}
            variant="secondary"
            size="sm"
            render={<AppLink href={see.href}>{see.label}</AppLink>}
          >
            {see.label}
          </ButtonLink>
        ),
      })}
    >
      {rows.length > 0 ? <BarList rows={rows} lineBelow /> : null}
    </ChartCard>
  );
}

function PaymentsCard({ insights, canSettle }: PaidProps) {
  const { head, parts, rows } = paymentsCard(insights);
  const settleUp = t("insights.settleUp");
  return (
    <ChartCard
      {...head}
      {...(canSettle && {
        noteAction: (
          <TextLink href="/money" render={<AppLink href="/money">{settleUp}</AppLink>}>
            {settleUp}
          </TextLink>
        ),
      })}
    >
      <SplitBar parts={parts} />
      <BarList rows={rows} render={rowLink} />
    </ChartCard>
  );
}

const HOURS_WIDTHS = [
  { min: 480, grow: 13 },
  { min: 280, grow: 3 },
];

export function BusinessCards({ insights, canSettle }: PaidProps) {
  const areas = areasCard(insights);
  const sources = leadSourcesCard(insights);
  return (
    <>
      <CardsRow {...HALVES}>
        <JobTypesCard insights={insights} />
        <TechsCard insights={insights} />
      </CardsRow>
      <CardsRow widths={HOURS_WIDTHS}>
        <BusyHoursCard insights={insights} />
        <GotAwayCard insights={insights} />
      </CardsRow>
      <CardsRow minWidth={300}>
        <ChartCard {...areas.head}>
          <BarList rows={areas.rows} top={areas.top} />
        </ChartCard>
        <ChartCard {...sources.head}>
          <BarList rows={sources.rows} top={sources.top} render={rowLink} />
        </ChartCard>
        <PaymentsCard insights={insights} canSettle={canSettle} />
      </CardsRow>
    </>
  );
}
