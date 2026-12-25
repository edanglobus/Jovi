// What to act on (design v4 web-insights), under the month's four numbers: what customers still owe and
// the last estimates (B463), and the customers who come back (B465).
import type { MoneyToActOn } from "@jovi/shared";
import { BarList, ButtonLink, ChartCard, SplitBar, SquareRow } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { AppLink, ESTIMATES_WAITING_HREF, UNPAID_JOBS_HREF } from "../../ui";
import type { useMoneyToActOn } from "../hooks/use-money-to-act-on";
import type { useComeBackCard } from "../hooks/use-returning-customers";
import { estimatesCard, unpaidCard } from "../money-to-act-on";
import { atBottom, CardLoading, CardsRow } from "./CardsRow";
import { ComeBackCard } from "./ComeBackCard";
import { PartError } from "./PartError";

const MIN_WIDTH = 300;

type CardProps = { money: MoneyToActOn; earlier: boolean; canSeeJobs: boolean };

/** The card's way to its jobs, at its bottom. */
const JobsButton = ({ href, label }: { href: string; label: string }) => (
  <div style={atBottom}>
    <ButtonLink
      href={href}
      variant="secondary"
      size="sm"
      render={<AppLink href={href}>{label}</AppLink>}
    >
      {label}
    </ButtonLink>
  </div>
);

function UnpaidCard({ money, earlier, canSeeJobs }: CardProps) {
  const card = unpaidCard(money, earlier);
  if (!card.rows) return <ChartCard {...card.head} />;
  return (
    <ChartCard {...card.head}>
      <SplitBar parts={card.parts} hideWords />
      <BarList rows={card.rows} />
      {canSeeJobs ? <JobsButton href={UNPAID_JOBS_HREF} label={t("insights.seeUnpaid")} /> : null}
    </ChartCard>
  );
}

function EstimatesCard({ money, earlier, canSeeJobs }: CardProps) {
  const card = estimatesCard(money, earlier);
  if (!card.rows) return <ChartCard {...card.head} />;
  return (
    <ChartCard {...card.head}>
      <SquareRow tones={card.squares} />
      <BarList rows={card.rows} />
      {canSeeJobs && card.waiting > 0 ? (
        <JobsButton
          href={ESTIMATES_WAITING_HREF}
          label={t("insights.followUp", { count: card.waiting })}
        />
      ) : null}
    </ChartCard>
  );
}

/** One row of what to act on: Unpaid, Estimates and who to call again, each part with its own ask. */
export function ActOnCards({
  money: { view, money, earlier, onRetry },
  comeBack,
  canSeeJobs,
}: {
  money: ReturnType<typeof useMoneyToActOn>;
  comeBack: ReturnType<typeof useComeBackCard>;
  canSeeJobs: boolean;
}) {
  if (view === "none") return null;
  const moneyCards =
    view === "error"
      ? [<PartError key="error" title={t("insights.toActOnError")} onRetry={onRetry} />]
      : money
        ? [
            <UnpaidCard key="unpaid" money={money} earlier={earlier} canSeeJobs={canSeeJobs} />,
            <EstimatesCard
              key="estimates"
              money={money}
              earlier={earlier}
              canSeeJobs={canSeeJobs}
            />,
          ]
        : [<CardLoading key="unpaid" />, <CardLoading key="estimates" />];
  return (
    <CardsRow minWidth={MIN_WIDTH}>
      {moneyCards}
      <ComeBackCard {...comeBack} isEarlier={earlier} />
    </CardsRow>
  );
}
