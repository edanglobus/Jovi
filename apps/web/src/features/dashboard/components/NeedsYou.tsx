import { type Board, callUrl, type TodayItem } from "@jovi/shared";
import { Button, ButtonLink, GroupCard, ListRow } from "@jovi/ui/web";
import { personName, t } from "../../../i18n";
import { MONEY_QUESTIONS_HREF, moneySettleHref } from "../../money";
import { AppLink } from "../../ui";
import { needText } from "../today";

/** Which buttons the person gets. Display only: the API decides. */
export interface NeedsYouRights {
  assign: boolean;
  /** Money shows the same business, so its questions can open. */
  money: boolean;
  settle: boolean;
}

type NoTechItem = Extract<TodayItem, { reason: "no_tech" }>;

const keyOf = (item: TodayItem) =>
  `${item.reason}-${item.reason === "balance" ? item.techId : item.job.id}`;

function LinkTo({ href, label }: { href: string; label: string }) {
  return (
    <ButtonLink
      href={href}
      variant="secondary"
      size="sm"
      render={<AppLink href={href}>{label}</AppLink>}
    >
      {label}
    </ButtonLink>
  );
}

/** The row's one button, or none when the person can't do it. */
function NeedButton({
  item,
  can,
  onAssign,
}: {
  item: TodayItem;
  can: NeedsYouRights;
  onAssign: (item: NoTechItem) => void;
}) {
  switch (item.reason) {
    case "late":
      return item.techPhone ? (
        <ButtonLink href={callUrl(item.techPhone)} size="sm">
          {t("dashboard.needsYou.call", { name: personName(item.job.techName) })}
        </ButtonLink>
      ) : null;
    case "no_tech":
      return can.assign ? (
        <Button size="sm" onClick={() => onAssign(item)}>
          {t("dashboard.needsYou.assign")}
        </Button>
      ) : null;
    case "not_closed":
      return <LinkTo href="/jobs" label={t("dashboard.needsYou.review")} />;
    case "question":
      return can.money ? (
        <LinkTo href={MONEY_QUESTIONS_HREF} label={t("dashboard.needsYou.review")} />
      ) : null;
    case "balance":
      return can.settle ? (
        <LinkTo href={moneySettleHref(item.techId)} label={t("dashboard.needsYou.settleUp")} />
      ) : null;
  }
}

/** What waits for the owner, in the API's order, each row with its one button. */
export function NeedsYou({
  board,
  now,
  can,
  onAssign,
}: {
  board: Board;
  now: Date;
  can: NeedsYouRights;
  onAssign: (item: NoTechItem) => void;
}) {
  const { needsYou, needsYouCount } = board;
  const more = needsYouCount - needsYou.length;
  return (
    <GroupCard title={t("dashboard.needsYou")} note={noteText(needsYou.length, more)}>
      {needsYou.map((item) => {
        const { title, line, urgent } = needText(item, board, now);
        return (
          <ListRow
            key={keyOf(item)}
            title={title}
            line={line}
            tone={urgent ? "warning" : "neutral"}
            end={<NeedButton item={item} can={can} onAssign={onAssign} />}
          />
        );
      })}
    </GroupCard>
  );
}

function noteText(shown: number, more: number): string | undefined {
  if (more > 0) return t("dashboard.needsYou.more", { count: more });
  return shown === 0 ? t("dashboard.needsYou.none") : undefined;
}
