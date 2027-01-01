import type { Board } from "@jovi/shared";
import { ButtonLink, GroupCard, ListRow } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { type CloseRights, closeShown } from "../../jobs";
import { moneyQuestionsHref } from "../../money";
import { useIsNewLook } from "../../new-look";
import { AppLink, moneySettleHref, UNPAID_JOBS_HREF } from "../../ui";
import type { OpenTodayJob } from "../hooks/use-today-job";
import { type NeedItem, needItems, needText, unpaidText } from "../today";
import { CloseButton } from "./CloseButton";

/** Which buttons the person gets. Display only: the API decides. */
export interface NeedsYouRights {
  assign: boolean;
  /** The business Money shows, when it is this one, so its questions can open; else null. */
  money: string | null;
  settle: boolean;
  close: CloseRights;
}

const keyOf = (item: NeedItem) =>
  `${item.reason}-${item.reason === "balance" ? item.techId : item.job.id}`;

/** A question and a balance are Money's: their button goes there. */
const opensJob = (item: NeedItem) => item.reason === "not_closed";

function LinkTo({ href, label, name }: { href: string; label: string; name: string }) {
  return (
    <ButtonLink
      href={href}
      variant={useIsNewLook() ? "soft" : "secondary"}
      size="sm"
      aria-label={name}
      render={<AppLink href={href}>{label}</AppLink>}
    >
      {label}
    </ButtonLink>
  );
}

/** A button's words, and its name with the row's title: rows repeat the same button. */
const named = (button: string, title: string) => ({
  label: button,
  name: t("dashboard.needsYou.buttonFor", { button, title }),
});

/** The row's button, or none when the person can't do it. */
function NeedButton({
  item,
  title,
  can,
  onOpenJob,
}: {
  item: NeedItem;
  title: string;
  can: NeedsYouRights;
  onOpenJob: OpenTodayJob;
}) {
  const review = named(t("dashboard.needsYou.review"), title);
  switch (item.reason) {
    case "not_closed":
      return (
        <>
          {/* The row is about the oldest one: closed, the next takes its place. */}
          {item.jobs > 1 ? (
            <LinkTo href="/jobs" {...named(t("dashboard.needsYou.seeAll"), title)} />
          ) : null}
          {closeShown(item.job.status, can.close) ? (
            <CloseButton title={title} onClick={() => onOpenJob(item.job.id, "close")} />
          ) : null}
        </>
      );
    case "question":
      return can.money ? <LinkTo href={moneyQuestionsHref(can.money)} {...review} /> : null;
    case "balance":
      return can.money && can.settle ? (
        <LinkTo
          href={moneySettleHref(can.money, item.techId)}
          {...named(t("dashboard.needsYou.settleUp"), title)}
        />
      ) : null;
  }
}

/** Always the last row. The API sends it only to someone who may read invoices. */
function UnpaidRow({ unpaid }: { unpaid: NonNullable<Board["unpaid"]> }) {
  const { title, line } = unpaidText(unpaid);
  return (
    <ListRow
      isInline
      title={title}
      line={line}
      end={<LinkTo href={UNPAID_JOBS_HREF} {...named(t("dashboard.needsYou.review"), title)} />}
    />
  );
}

/** What waits for the owner beside the day's jobs, in the API's order, each row with its one button. No card with none. */
export function NeedsYou({
  board,
  can,
  onOpenJob,
}: {
  board: Board;
  can: NeedsYouRights;
  onOpenJob: OpenTodayJob;
}) {
  const { needsYou, needsYouCount, unpaid } = board;
  const items = needItems(board);
  const more = needsYouCount - needsYou.length;
  if (items.length === 0 && !unpaid && more === 0) return null;
  return (
    <GroupCard
      title={t("dashboard.needsYou")}
      {...(more > 0 && { note: t("dashboard.needsYou.more", { count: more }) })}
    >
      {items.map((item) => {
        const { title, line } = needText(item, board);
        return (
          <ListRow
            key={keyOf(item)}
            isInline
            title={title}
            line={line}
            onOpen={opensJob(item) ? () => onOpenJob(item.job.id) : undefined}
            end={<NeedButton {...{ item, title, can, onOpenJob }} />}
          />
        );
      })}
      {unpaid && <UnpaidRow unpaid={unpaid} />}
    </GroupCard>
  );
}
