// The board's cards. What they say and where a tap leads is in ../day-steps.ts,
// ../needs-you.ts and ../techs.ts.
import type { BoardJob } from "@jovi/shared";
import { Button, EmptyRow, GroupCard, ListRow, OutlineRows } from "@jovi/ui";
import type { Href } from "expo-router";
import { t } from "../../../i18n";
import { DoNowButton, type NowJob } from "../../do-now";
import type { canceledCard, doneCard, emptyDay, stepCards } from "../day-steps";
import type { NeedButton, NeedRow, needsYouCard } from "../needs-you";
import type { comingUpCard, techsCard } from "../techs";

type OnJob = (job: BoardJob) => void;
type OnOpen = (href: Href) => void;
type OnDoNow = (job: NowJob) => void;

/** What a tap does: Job actions, else a page, else nothing. */
function tapOf({ job, href }: Pick<NeedRow, "job" | "href">, onJob: OnJob, onOpen: OnOpen) {
  if (job) return () => onJob(job);
  return href ? () => onOpen(href) : undefined;
}

/** What opens from a row. */
interface Taps {
  onJob: OnJob;
  onOpen: OnOpen;
  onButton: (button: NeedButton) => void;
}

function RowButton({ button, onButton }: { button: NeedButton } & Pick<Taps, "onButton">) {
  return (
    <Button
      size="sm"
      variant="secondary"
      icon={"url" in button ? "phone" : undefined}
      aria-label={button.name}
      onPress={() => onButton(button)}
    >
      {button.label}
    </Button>
  );
}

export function NeedsYou({
  card: { count, rows, more },
  onJob,
  onOpen,
  onButton,
}: { card: NonNullable<ReturnType<typeof needsYouCard>> } & Taps) {
  return (
    <GroupCard title={t("board.needsYou")} count={String(count)} note={more ?? undefined}>
      {rows.map(({ button, ...row }) => (
        <ListRow
          key={row.id}
          title={row.title}
          lead={row.lead}
          line={row.line}
          tone={row.tone}
          onPress={tapOf(row, onJob, onOpen)}
          end={button ? <RowButton button={button} onButton={onButton} /> : undefined}
        />
      ))}
    </GroupCard>
  );
}

/** One step of the day: "On the way", what it means, and the jobs that stand there. */
export function Step({
  card: { title, line, count, hasLate, rows },
  onJob,
  onOpen,
  onButton,
  onDoNow,
}: { card: ReturnType<typeof stepCards>[number]; onDoNow: OnDoNow } & Taps) {
  return (
    <GroupCard title={title} line={line} count={count} isCountWarning={hasLate}>
      {rows.map(({ button, now, ...row }) => (
        <ListRow
          key={row.id}
          title={row.title}
          lead={row.lead}
          line={row.line}
          tone={row.tone}
          onPress={tapOf(row, onJob, onOpen)}
          end={
            button ? (
              <RowButton button={button} onButton={onButton} />
            ) : now ? (
              <DoNowButton job={now} onPress={onDoNow} />
            ) : undefined
          }
        />
      ))}
    </GroupCard>
  );
}

/** A day with no job at all. */
export function EmptyDay({
  card: { title, line },
}: {
  card: NonNullable<ReturnType<typeof emptyDay>>;
}) {
  return (
    <GroupCard title={t("board.jobs")}>
      <EmptyRow icon={line ? "plus" : "briefcase"} title={title} body={line ?? undefined} />
      <OutlineRows rows={2} />
    </GroupCard>
  );
}

export function Techs({
  card: { rows, empty },
  onJob,
  onOpen,
}: {
  card: ReturnType<typeof techsCard>;
  onJob: OnJob;
  onOpen: OnOpen;
}) {
  return (
    <GroupCard title={t("board.techs")}>
      {empty ? (
        <ListRow
          icon="users"
          title={empty.title}
          line={empty.href ? t("board.techs.noneBody") : undefined}
          onPress={tapOf({ job: null, href: empty.href }, onJob, onOpen)}
        />
      ) : null}
      {rows.map(({ id, name, line, job }) => (
        <ListRow
          key={id}
          avatar={name}
          title={name}
          line={line}
          onPress={tapOf({ job, href: null }, onJob, onOpen)}
        />
      ))}
    </GroupCard>
  );
}

export function ComingUp({
  card: { count, rows, more },
  onJob,
  onOpen,
  onDoNow,
}: {
  card: NonNullable<ReturnType<typeof comingUpCard>>;
  onJob: OnJob;
  onOpen: OnOpen;
  onDoNow: OnDoNow;
}) {
  return (
    <GroupCard title={t("board.comingUp")} count={String(count)} note={more ?? undefined}>
      {rows.map((row) => (
        <ListRow
          key={row.id}
          title={row.title}
          lead={row.lead}
          line={row.line}
          onPress={tapOf({ job: row.job, href: null }, onJob, onOpen)}
          end={row.now ? <DoNowButton job={row.now} onPress={onDoNow} /> : undefined}
        />
      ))}
    </GroupCard>
  );
}

/** Done, with the day's money on the band, or the canceled ones. */
export function Closed({
  card: { title, line, amount, rows },
  onOpen,
}: {
  card: NonNullable<ReturnType<typeof doneCard>> | NonNullable<ReturnType<typeof canceledCard>>;
  onOpen: OnOpen;
}) {
  return (
    <GroupCard title={title} line={line} amount={amount}>
      {rows.map(({ amount: paid, href, ...row }) => (
        <ListRow
          key={row.id}
          title={row.title}
          lead={row.lead}
          line={row.line}
          amount={paid ?? undefined}
          onPress={href ? () => onOpen(href) : undefined}
        />
      ))}
    </GroupCard>
  );
}
