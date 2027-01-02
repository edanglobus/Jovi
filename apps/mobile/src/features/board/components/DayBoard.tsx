// One business's day in the new look (B899, design/v4/servlex-look): its counts and money, then the jobs by step,
// what else needs the owner, and the jobs of later days. The blue card over it is DayHead.
import type { BoardJob, DayTileId } from "@jovi/shared";
import {
  DayNumbers,
  DayShape,
  FormNote,
  JobRow,
  StateCard,
  StepGroup,
  StepTiles,
  space,
  themed,
} from "@jovi/ui";
import { type ReactNode, useEffect, useState } from "react";
import { Text, View } from "react-native";
import { t } from "../../../i18n";
import { useJustSent } from "../../new-job";
import { NotLoaded } from "../../shell";
import {
  type DayAct,
  type DayHint,
  type DayOfBoard,
  type DayPress,
  dayGroups,
  dayMoney,
  dayTiles,
  hasSwipes,
  laterGroup,
  myJobsGroup,
  sentFirst,
} from "../day-look";
import { canceledCard } from "../day-steps";
import type { BoardRead } from "../hooks/use-board";
import { useDayPress } from "../hooks/use-day-press";
import { type NeedButton, needsYouCard } from "../needs-you";
import { jobsBehind } from "../open-jobs";
import { BoardJobActions } from "./BoardJobActions";
import { DaySteps } from "./DaySteps";
import { QuietCard } from "./QuietCard";

export function DayBoard({
  read,
  of,
  name,
  onAct,
  hint,
  onSwiped,
  movingId,
  quiet,
  hasMascot = true,
  onEmptyTile,
  children,
}: {
  read: BoardRead;
  /** Undefined until the board is read. */
  of: DayOfBoard | undefined;
  /** The business's name, when Today has two boards or more. */
  name: string | null;
  /** The next step of a job, or Do it now: Today does it. */
  onAct: (act: DayAct) => void;
  /** Said once, on the first board with a job to swipe. */
  hint: DayHint | null;
  onSwiped: (() => void) | undefined;
  /** The job whose step is on its way. */
  movingId: string | null;
  /** The words of a day with nothing ahead. */
  quiet?: { title: string; line: string } | null;
  /** False when he stands on the page already: never two. */
  hasMascot?: boolean;
  /** The picked count has no job, so the mascot stands in the page. */
  onEmptyTile?: (businessId: string, isEmpty: boolean) => void;
  /** Between the day's numbers and its jobs: what can't wait (offers). */
  children?: ReactNode;
}) {
  const styles = useStyles();
  const { state, refetch } = read;
  return (
    <View style={styles.box}>
      {name ? (
        <Text role="heading" style={styles.name}>
          {name}
        </Text>
      ) : null}
      {of ? (
        <Day {...{ of, onAct, hint, onSwiped, movingId, quiet, hasMascot, onEmptyTile }}>
          {children}
        </Day>
      ) : (
        <>
          {/* What comes first would be pushed down by the day. */}
          {state === "loading" ? null : children}
          {state === "loading" ? (
            <Loading />
          ) : state === "failed" && !name ? (
            // The only board there is: all of Today.
            <NotLoaded what={t("notLoaded.jobs")} onRetry={refetch} tab="today" />
          ) : (
            <StateCard
              inline
              tone="neutral"
              title={t(state === "offline" ? "board.offline" : "board.failed")}
              action={{ label: t("board.retry"), onPress: refetch }}
            />
          )}
        </>
      )}
    </View>
  );
}

function Loading() {
  return (
    <View accessible aria-busy aria-label={t("board.loading")}>
      <DayShape />
    </View>
  );
}

type DayProps = Pick<
  Parameters<typeof DayBoard>[0],
  "onAct" | "hint" | "onSwiped" | "movingId" | "quiet" | "hasMascot" | "onEmptyTile"
> & {
  of: DayOfBoard;
  children: ReactNode;
};

function Day({ of, onAct, hint, quiet, hasMascot, onEmptyTile, children, ...row }: DayProps) {
  const { board, day, view } = of;
  const [only, setOnly] = useState<DayTileId | null>(null);
  const [picked, setPicked] = useState<BoardJob[]>([]);
  const pick = (job: BoardJob) => setPicked(jobsBehind(job, board, view));
  const { press, problem } = useDayPress(view.businessId, pick, onAct);
  const own = only ? null : myJobsGroup(of);
  const sent = useJustSent((jobId) =>
    day.steps.some(
      ({ step, jobs }) => step === "offered" && jobs.some(({ job }) => job.id === jobId),
    ),
  );
  const groups = sentFirst([...(own ? [own] : []), ...dayGroups(of, only)], sent);
  const later = only ? null : laterGroup(of);
  const isHintLater = !groups.some(hasSwipes);
  // With nothing left today, tomorrow comes before what is done.
  const tomorrow = later ? (
    <DaySteps groups={[later]} onPress={press} hint={isHintLater ? hint : null} {...row} />
  ) : null;
  return (
    <>
      <StepTiles
        label={t("day.tiles")}
        tiles={dayTiles(day, only)}
        onPress={(id) => setOnly((now) => (now === id ? null : (id as DayTileId)))}
      />
      <DayNumbers items={dayMoney(board)} />
      {children}
      {problem ? <FormNote tone="error">{problem}</FormNote> : null}
      <Calm
        tile={groups.length === 0 ? only : null}
        businessId={view.businessId}
        {...{ quiet, hasMascot, onEmptyTile }}
      />
      {only ? null : <NeedsYou of={of} onPress={press} />}
      {day.isQuiet ? tomorrow : null}
      <DaySteps groups={groups} onPress={press} hint={isHintLater ? null : hint} {...row} />
      {only ? null : <Canceled of={of} onPress={press} />}
      {day.isQuiet ? null : tomorrow}
      <BoardJobActions
        businessId={view.businessId}
        me={view.me}
        picked={picked}
        onPick={setPicked}
        onClose={() => setPicked([])}
      />
    </>
  );
}

/** One card at a time: what a pressed count of 0 says takes the place of the quiet day's. */
function Calm({
  tile,
  businessId,
  quiet,
  hasMascot = true,
  onEmptyTile,
}: Pick<DayProps, "quiet" | "hasMascot" | "onEmptyTile"> & {
  tile: DayTileId | null;
  businessId: string;
}) {
  const isEmptyTile = tile !== null;
  useEffect(() => onEmptyTile?.(businessId, isEmptyTile), [onEmptyTile, businessId, isEmptyTile]);
  const words = tile
    ? { title: t(`day.tile.empty.${tile}`), line: t(`day.tile.emptyLine.${tile}`) }
    : quiet;
  return words ? <QuietCard {...words} hasMascot={hasMascot} /> : null;
}

type Part = { of: DayOfBoard; onPress: (press: DayPress) => void };

const pressOf = (button: NeedButton): DayPress =>
  "url" in button
    ? { url: button.url }
    : "href" in button
      ? { href: button.href }
      : { job: button.job };

/** What waits beside the day's jobs: not closed, a question, a balance, unpaid invoices. */
function NeedsYou({ of: { board, view }, onPress }: Part) {
  const card = needsYouCard(board, view);
  if (!card || (card.rows.length === 0 && !card.more)) return null;
  return (
    <StepGroup title={t("board.needsYou")} color="needsTech" end={card.more ?? undefined}>
      {card.rows.map(({ id, title, line, button, job, href }) => (
        <JobRow
          key={id}
          title={title}
          line={line}
          onPress={job ? () => onPress({ job }) : href ? () => onPress({ href }) : undefined}
          action={
            button
              ? {
                  label: button.label,
                  spoken: button.name,
                  onPress: () => onPress(pressOf(button)),
                }
              : undefined
          }
        />
      ))}
    </StepGroup>
  );
}

/** A canceled job is at no step. */
function Canceled({ of: { board, view }, onPress }: Part) {
  const card = canceledCard(board, view);
  if (!card) return null;
  return (
    <StepGroup title={card.title}>
      {card.rows.map(({ id, title, line, href }) => (
        <JobRow
          key={id}
          title={title}
          line={line}
          onPress={href ? () => onPress({ href }) : undefined}
        />
      ))}
    </StepGroup>
  );
}

const useStyles = themed((colors) => ({
  box: { gap: space.md },
  name: {
    fontSize: 20,
    fontWeight: "700",
    color: colors.text.primary,
    paddingHorizontal: space.xs,
  },
}));
