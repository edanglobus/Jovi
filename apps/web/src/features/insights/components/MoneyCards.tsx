// Money to act on (B463, design v4 web-insights): what customers still owe and the last estimates,
// under the month's four numbers.
import type { MoneyToActOn } from "@jovi/shared";
import { BarList, Button, ButtonLink, ChartCard, SplitBar, SquareRow } from "@jovi/ui/web";
import type { CSSProperties } from "react";
import { t } from "../../../i18n";
import { AppLink, UNPAID_JOBS_HREF } from "../../ui";
import type { useMoneyToActOn } from "../hooks/use-money-to-act-on";
import { estimatesCard, unpaidCard } from "../money-to-act-on";
import { CardsLoading, CardsRow } from "./CardsRow";

const MIN_WIDTH = 300;
/** As high as a card with its three rows, so nothing below jumps. */
const LOADING_HEIGHT = 340;
/** At the card's bottom, however high its neighbor is. */
const atBottom: CSSProperties = { marginBlockStart: "auto" };

type CardProps = { money: MoneyToActOn; earlier: boolean };

function UnpaidCard({ money, earlier, canSeeJobs }: CardProps & { canSeeJobs: boolean }) {
  const card = unpaidCard(money, earlier);
  if (!card.rows) return <ChartCard {...card.head} />;
  const see = t("insights.seeUnpaid");
  return (
    <ChartCard {...card.head}>
      <SplitBar parts={card.parts} hideWords />
      <BarList rows={card.rows} />
      {canSeeJobs ? (
        <div style={atBottom}>
          <ButtonLink
            href={UNPAID_JOBS_HREF}
            variant="secondary"
            size="sm"
            render={<AppLink href={UNPAID_JOBS_HREF}>{see}</AppLink>}
          >
            {see}
          </ButtonLink>
        </div>
      ) : null}
    </ChartCard>
  );
}

function EstimatesCard({ money, earlier }: CardProps) {
  const card = estimatesCard(money, earlier);
  if (!card.rows) return <ChartCard {...card.head} />;
  return (
    <ChartCard {...card.head}>
      <SquareRow tones={card.squares} />
      <BarList rows={card.rows} />
    </ChartCard>
  );
}

export function MoneyCards({
  view,
  money,
  earlier,
  onRetry,
  canSeeJobs,
}: ReturnType<typeof useMoneyToActOn> & { canSeeJobs: boolean }) {
  if (view === "none") return null;
  if (view === "error") {
    return (
      <div role="alert">
        <ChartCard
          title={t("insights.toActOnError")}
          action={
            <Button variant="secondary" size="sm" onClick={onRetry}>
              {t("ui.error.retry")}
            </Button>
          }
        />
      </div>
    );
  }
  if (!money) {
    return <CardsLoading kind="card" count={2} blockSize={LOADING_HEIGHT} minWidth={MIN_WIDTH} />;
  }
  return (
    <CardsRow minWidth={MIN_WIDTH}>
      <UnpaidCard money={money} earlier={earlier} canSeeJobs={canSeeJobs} />
      <EstimatesCard money={money} earlier={earlier} />
    </CardsRow>
  );
}
