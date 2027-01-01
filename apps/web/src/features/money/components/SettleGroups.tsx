// The techs in the new look (B958, design/v4/servlex-look picture 12): one row each, which says who owes. A row
// opens the tech; Settle opens the step that says who pays.
import type { JobsToSettle, ListedBalance } from "@jovi/shared";
import { Button, ButtonLink, GroupCard, ListRow } from "@jovi/ui/web";
import { personName, t } from "../../../i18n";
import { useUserId } from "../../auth";
import { AppLink } from "../../ui";
import { toSettleRow } from "../jobs-to-settle";
import { amountText } from "../money";
import { openFirst, techLine } from "../money-look";
import { rowName } from "../questions";
import { JOBS_TO_SETTLE_HREF } from "../url";
import "../money.css";

export type SettleGroupsProps = {
  balances: ListedBalance[];
  list: JobsToSettle | undefined;
  timeZone: string;
  disputed: ReadonlySet<string>;
  selectedId: string | null;
  /** Without it no row has the button. */
  canSettle: boolean;
  /** False while offline or stale: the button stays but does nothing. */
  canSend: boolean;
  onSelect: (techId: string) => void;
  onSettleUp: (techId: string) => void;
};

function TechRow({ tech, view }: { tech: ListedBalance; view: SettleGroupsProps }) {
  const { techId, balanceCents } = tech;
  const name = personName(tech.techName);
  return (
    <ListRow
      isTight
      avatar={name}
      title={rowName(name, view.disputed.has(techId))}
      line={techLine(tech, view.timeZone)}
      onOpen={() => view.onSelect(techId)}
      isOpen={view.selectedId === techId}
      end={
        balanceCents === 0 ? null : (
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
        )
      }
    />
  );
}

/** "9 jobs to settle": every open job by itself (B670). */
function AllJobs({ list }: { list: JobsToSettle | undefined }) {
  const label = toSettleRow(list).title;
  return (
    <ButtonLink
      href={JOBS_TO_SETTLE_HREF}
      variant="tertiary"
      size="sm"
      render={<AppLink href={JOBS_TO_SETTLE_HREF}>{label}</AppLink>}
    >
      {label}
    </ButtonLink>
  );
}

export function SettleGroups(view: SettleGroupsProps) {
  const techs = openFirst(view.balances, useUserId());
  if (techs.length === 0) return null;
  return (
    <GroupCard title={t("money.yourTechs")} action={<AllJobs list={view.list} />}>
      {techs.map((tech) => (
        <TechRow key={tech.techId} tech={tech} view={view} />
      ))}
    </GroupCard>
  );
}
