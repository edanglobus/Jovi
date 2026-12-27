// The board's cards. What they say and where a tap leads is in ../needs-you.ts and ../techs.ts.
import type { BoardJob } from "@jovi/shared";
import { Button, EmptyRow, GroupCard, ListRow, OutlineRows } from "@jovi/ui";
import type { Href } from "expo-router";
import { t } from "../../../i18n";
import { DoNowButton, type NowJob } from "../../do-now";
import { CheckRow } from "../../shell";
import type { NeedButton, NeedRow, needsYouCard } from "../needs-you";
import type { closedCard, comingUpCard, laterCard, techsCard } from "../techs";

type OnJob = (job: BoardJob) => void;
type OnOpen = (href: Href) => void;
type OnDoNow = (job: NowJob) => void;

/** What a tap does: Job actions, else a page, else nothing. */
function tapOf({ job, href }: Pick<NeedRow, "job" | "href">, onJob: OnJob, onOpen: OnOpen) {
  if (job) return () => onJob(job);
  return href ? () => onOpen(href) : undefined;
}

export function NeedsYou({
  card,
  onJob,
  onOpen,
  onButton,
}: {
  card: ReturnType<typeof needsYouCard>;
  onJob: OnJob;
  onOpen: OnOpen;
  onButton: (button: NeedButton) => void;
}) {
  const { count, rows, more, empty } = card;
  return (
    <GroupCard
      title={t("board.needsYou")}
      count={count > 0 ? String(count) : undefined}
      note={more ?? undefined}
    >
      {empty ? <CheckRow title={empty} line={t("board.caughtUpBody")} /> : null}
      {rows.map(({ button, ...row }) => (
        <ListRow
          key={row.id}
          title={row.title}
          lead={row.lead}
          line={row.line}
          tone={row.tone}
          onPress={tapOf(row, onJob, onOpen)}
          end={
            button ? (
              <Button
                size="sm"
                variant="secondary"
                icon={"url" in button ? "phone" : undefined}
                aria-label={button.name}
                onPress={() => onButton(button)}
              >
                {button.label}
              </Button>
            ) : undefined
          }
        />
      ))}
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

type Later = ReturnType<typeof laterCard>["rows"][number];

function LaterRow({
  title,
  lead,
  line,
  job,
  now,
  onJob,
  onDoNow,
}: Later & { onJob: OnJob; onDoNow: OnDoNow }) {
  return (
    <ListRow
      title={title}
      lead={lead}
      line={line}
      onPress={job ? () => onJob(job) : undefined}
      end={now ? <DoNowButton job={now} onPress={onDoNow} /> : undefined}
    />
  );
}

export function RestOfToday({
  card: { rows, empty },
  onJob,
  onDoNow,
}: {
  card: ReturnType<typeof laterCard>;
  onJob: OnJob;
  onDoNow: OnDoNow;
}) {
  if (!empty && rows.length === 0) return null;
  if (empty && !empty.outline) return <GroupCard title={t("board.later")} note={empty.title} />;
  return (
    <GroupCard title={t("board.later")}>
      {empty ? (
        <EmptyRow
          icon={empty.line ? "plus" : "briefcase"}
          title={empty.title}
          body={empty.line ?? undefined}
        />
      ) : null}
      {empty ? <OutlineRows rows={2} /> : null}
      {rows.map((row) => (
        <LaterRow key={row.id} {...row} onJob={onJob} onDoNow={onDoNow} />
      ))}
    </GroupCard>
  );
}

export function ComingUp({
  card: { count, rows, more },
  onJob,
  onDoNow,
}: {
  card: NonNullable<ReturnType<typeof comingUpCard>>;
  onJob: OnJob;
  onDoNow: OnDoNow;
}) {
  return (
    <GroupCard title={t("board.comingUp")} count={String(count)} note={more ?? undefined}>
      {rows.map((row) => (
        <LaterRow key={row.id} {...row} onJob={onJob} onDoNow={onDoNow} />
      ))}
    </GroupCard>
  );
}

export function ClosedToday({
  card: { amount, rows },
  onOpen,
}: {
  card: NonNullable<ReturnType<typeof closedCard>>;
  onOpen: OnOpen;
}) {
  return (
    <GroupCard title={t("board.closed")} amount={amount}>
      {rows.map(({ id, title, lead, line, amount: paid, href }) => (
        <ListRow
          key={id}
          title={title}
          lead={lead}
          line={line}
          amount={paid ?? undefined}
          onPress={href ? () => onOpen(href) : undefined}
        />
      ))}
    </GroupCard>
  );
}
