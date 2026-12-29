// The balances in the new look (B913, design/v4/servlex-look): who owes the business on one side, whom it owes
// on the other. A line opens the tech; Settle opens the step that says who pays.
import { balanceTotals, type ListedBalance } from "@jovi/shared";
import { Button, EmptyRow, GroupCard, ListRow } from "@jovi/ui/web";
import { personName, t } from "../../../i18n";
import { amountText, moneyCards } from "../money";
import { rowName } from "../questions";
import "../money.css";

export type SettleGroupsProps = {
  balances: ListedBalance[];
  disputed: ReadonlySet<string>;
  selectedId: string | null;
  /** Without it no line has the button. */
  canSettle: boolean;
  /** False while offline or stale: the button stays but does nothing. */
  canSend: boolean;
  onSelect: (techId: string) => void;
  onSettleUp: (techId: string) => void;
};

function SettleLine({ tech, view }: { tech: ListedBalance; view: SettleGroupsProps }) {
  const { techId, balanceCents, jobs } = tech;
  const name = personName(tech.techName);
  return (
    <ListRow
      avatar={name}
      title={rowName(name, view.disputed.has(techId))}
      {...(jobs > 0 && { line: t("money.toSettle.jobs", { count: jobs }) })}
      onOpen={() => view.onSelect(techId)}
      isOpen={view.selectedId === techId}
      end={
        <>
          <span className="money-amount">{amountText(balanceCents)}</span>
          {view.canSettle ? (
            <Button
              variant="soft"
              size="sm"
              aria-label={t("money.settleUpWith", { name })}
              aria-disabled={!view.canSend || undefined}
              onClick={() => {
                if (view.canSend) view.onSettleUp(techId);
              }}
            >
              {t("money.settle.short")}
            </Button>
          ) : null}
        </>
      }
    />
  );
}

/** Techs with $0.00: a press opens what they did before. */
function AllSettled({ techs, view }: { techs: ListedBalance[]; view: SettleGroupsProps }) {
  if (techs.length === 0) return null;
  return (
    <div className="money-even on-page is-bare">
      <h2>{t("money.toSettle.allSettled")}</h2>
      {techs.map((tech) => (
        <Button
          key={tech.techId}
          variant="tertiary"
          size="sm"
          onClick={() => view.onSelect(tech.techId)}
        >
          {rowName(personName(tech.techName), view.disputed.has(tech.techId))}
        </Button>
      ))}
    </div>
  );
}

export function SettleGroups(view: SettleGroupsProps) {
  const { balances } = view;
  if (balances.length === 0) {
    return (
      <GroupCard
        title={t("money.settleUp")}
        empty={<EmptyRow icon="wallet" title={t("money.empty")} body={t("money.emptyBody")} />}
      />
    );
  }
  const totals = balanceTotals(balances);
  const sums = moneyCards(balances);
  const lines = (techs: readonly ListedBalance[]) =>
    techs.map((tech) => <SettleLine key={tech.techId} tech={tech} view={view} />);
  return (
    <div>
      <div className="money-sides">
        <GroupCard
          title={t("money.owedToYou")}
          titleStep="done"
          total={sums.owedToYou.amount}
          {...(totals.owedToYou.techs.length === 0 && { note: t("money.nobodyOwes") })}
        >
          {lines(totals.owedToYou.techs)}
        </GroupCard>
        <GroupCard
          title={t("money.youOwe")}
          titleStep="needsTech"
          total={sums.youOwe.amount}
          {...(totals.youOwe.techs.length === 0 && { note: t("money.youOweNobody") })}
        >
          {lines(totals.youOwe.techs)}
        </GroupCard>
      </div>
      <AllSettled techs={balances.filter((one) => one.balanceCents === 0)} view={view} />
    </div>
  );
}
