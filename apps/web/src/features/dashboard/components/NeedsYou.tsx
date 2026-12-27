import type { Board, TodayItem } from "@jovi/shared";
import { Button, ButtonLink, EmptyRow, GroupCard, ListRow } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { type CloseRights, callTech, closeShown } from "../../jobs";
import { moneyQuestionsHref, moneySettleHref } from "../../money";
import { AppLink, UNPAID_JOBS_HREF } from "../../ui";
import type { OpenTodayJob } from "../hooks/use-today-job";
import { needText, unpaidText } from "../today";
import { CloseButton } from "./CloseButton";

/** Which buttons the person gets. Display only: the API decides. */
export interface NeedsYouRights {
  assign: boolean;
  /** The business Money shows, when it is this one, so its questions can open; else null. */
  money: string | null;
  settle: boolean;
  close: CloseRights;
}

type NoTechItem = Extract<TodayItem, { reason: "no_tech" }>;

const keyOf = (item: TodayItem) =>
  `${item.reason}-${item.reason === "balance" ? item.techId : item.job.id}`;

/** A question and a balance are Money's: their button goes there. */
const opensJob = (item: TodayItem) => item.reason !== "balance" && item.reason !== "question";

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
  onAssign,
  onOpenJob,
}: {
  item: TodayItem;
  title: string;
  can: NeedsYouRights;
  onOpenJob: OpenTodayJob;
  onAssign: (item: NoTechItem) => void;
}) {
  const assign = named(t("dashboard.needsYou.assign"), title);
  const review = named(t("dashboard.needsYou.review"), title);
  switch (item.reason) {
    case "late": {
      if (!item.techPhone) return null;
      const call = callTech({ name: item.job.techName, phone: item.techPhone }, title);
      return (
        <ButtonLink variant="secondary" size="sm" href={call.href}>
          {call.label}
        </ButtonLink>
      );
    }
    case "no_tech":
      return can.assign ? (
        <Button
          variant="secondary"
          size="sm"
          aria-label={assign.name}
          onClick={() => onAssign(item)}
        >
          {assign.label}
        </Button>
      ) : null;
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
      title={title}
      line={line}
      end={<LinkTo href={UNPAID_JOBS_HREF} {...named(t("dashboard.needsYou.review"), title)} />}
    />
  );
}

/** What waits for the owner, in the API's order, each row with its one button. */
export function NeedsYou({
  board,
  now,
  can,
  onAssign,
  onOpenJob,
}: {
  board: Board;
  now: Date;
  can: NeedsYouRights;
  onOpenJob: OpenTodayJob;
  onAssign: (item: NoTechItem) => void;
}) {
  const { needsYou, needsYouCount, unpaid } = board;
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
            onOpen={opensJob(item) ? () => onOpenJob(item.job.id) : undefined}
            end={<NeedButton {...{ item, title, can, onAssign, onOpenJob }} />}
          />
        );
      })}
      {unpaid && <UnpaidRow unpaid={unpaid} />}
    </GroupCard>
  );
}
