import { type Board, callUrl, type TodayItem } from "@jovi/shared";
import { Button, ButtonLink, EmptyRow, GroupCard, ListRow } from "@jovi/ui/web";
import { personName, t } from "../../../i18n";
import { moneyQuestionsHref, moneySettleHref } from "../../money";
import { AppLink } from "../../ui";
import { needText } from "../today";

/** Which buttons the person gets. Display only: the API decides. */
export interface NeedsYouRights {
  assign: boolean;
  /** The business Money shows, when it is this one, so its questions can open; else null. */
  money: string | null;
  settle: boolean;
}

type NoTechItem = Extract<TodayItem, { reason: "no_tech" }>;

const keyOf = (item: TodayItem) =>
  `${item.reason}-${item.reason === "balance" ? item.techId : item.job.id}`;

function LinkTo({ href, label, name }: { href: string; label: string; name: string }) {
  return (
    <ButtonLink
      href={href}
      variant="secondary"
      size="sm"
      aria-label={name}
      render={<AppLink href={href}>{label}</AppLink>}
    >
      {label}
    </ButtonLink>
  );
}

/** The row's one button, or none when the person can't do it. */
function NeedButton({
  item,
  title,
  can,
  onAssign,
}: {
  item: TodayItem;
  /** The row's title, in the button's name: rows repeat the same button. */
  title: string;
  can: NeedsYouRights;
  onAssign: (item: NoTechItem) => void;
}) {
  const named = (button: string) => ({
    label: button,
    name: t("dashboard.needsYou.buttonFor", { button, title }),
  });
  const assign = named(t("dashboard.needsYou.assign"));
  const review = named(t("dashboard.needsYou.review"));
  switch (item.reason) {
    case "late":
      return item.techPhone ? (
        <ButtonLink href={callUrl(item.techPhone)} size="sm">
          {t("dashboard.needsYou.call", { name: personName(item.job.techName) })}
        </ButtonLink>
      ) : null;
    case "no_tech":
      return can.assign ? (
        <Button size="sm" aria-label={assign.name} onClick={() => onAssign(item)}>
          {assign.label}
        </Button>
      ) : null;
    case "not_closed":
      return <LinkTo href="/jobs" {...review} />;
    case "question":
      return can.money ? <LinkTo href={moneyQuestionsHref(can.money)} {...review} /> : null;
    case "balance":
      return can.money && can.settle ? (
        <LinkTo
          href={moneySettleHref(can.money, item.techId)}
          {...named(t("dashboard.needsYou.settleUp"))}
        />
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
    <GroupCard
      title={t("dashboard.needsYou")}
      {...(more > 0 && { note: t("dashboard.needsYou.more", { count: more }) })}
      empty={
        more > 0 ? null : (
          <EmptyRow
            tone="done"
            title={t("dashboard.needsYou.none")}
            body={t("dashboard.needsYou.noneBody")}
          />
        )
      }
    >
      {needsYou.map((item) => {
        const { title, line, urgent } = needText(item, board, now);
        return (
          <ListRow
            key={keyOf(item)}
            title={title}
            line={line}
            tone={urgent ? "warning" : "neutral"}
            end={<NeedButton item={item} title={title} can={can} onAssign={onAssign} />}
          />
        );
      })}
    </GroupCard>
  );
}
