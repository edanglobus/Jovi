// Web TeamHours (design/v4/servlex-look/2-web-uses-its-width.webp): the day of each person side by side, to say who
// goes and when. Under each name if they are free then; a name picks the person, and an empty hour the time too.
import type { StepColor } from "@jovi/shared";
import { useLayoutEffect, useRef } from "react";
import { cn } from "./cn";
import { hoursFrom, topUnder } from "./day-place";
import { Icon } from "./Icon";
import { STEP_FILL, STEP_TINT } from "./step-classes";
import { Tooltip } from "./Tooltip";

type Placed = { startMinute: number; minutes: number };

export type TeamHoursJob = Placed & {
  id: string;
  title: string;
  /** "11:30 AM" */
  line: string;
  color: StepColor;
  /** Done: a light one. */
  isOver: boolean;
  lane: { lane: number; of: number };
};

export type TeamHoursColumn = {
  id: string;
  /** "Mike", or "You". */
  name: string;
  fullName: string;
  isPicked: boolean;
  /** A press on the name. Left out: the person's own column, which is picked by `take`. */
  onName?: (() => void) | undefined;
  /** "Free", "Until 4:45 PM", "Not taking offers". */
  line: string;
  jobs: readonly TeamHoursJob[];
  /** A press on an empty place of the day, in minutes from its midnight. */
  onTime?: ((minute: number) => void) | undefined;
  /** The new job, where it lands. `isDraft`: something is still missing. */
  picked?: (Placed & { words: string; line?: string | undefined; isDraft: boolean }) | undefined;
  /** In the place of `picked`, for their own column: "I'll take it", one press. */
  take?: (Placed & { words: string; onPress: () => void }) | undefined;
};

export type TeamHoursProps = {
  /** "Who goes?" */
  label: string;
  /** The hour at the top when it opens, and when another time is asked for. */
  opensAt: number;
  /** The day and the time asked for: while it is the same, the hours stay where the person put them. */
  place: string;
  fromHour: number;
  /** "8 AM" and on, the end of the last hour too. */
  hours: readonly string[];
  /** From the day's midnight; null: not in the hours shown. */
  nowMinute: number | null;
  columns: readonly TeamHoursColumn[];
};

const HOUR = 44;
/** From the hour it opens at, so the picked time shows whole. */
const HOURS_IN_VIEW = 3;
/** One line of words fits in it. */
const LOWEST = 22;
/** Two lines fit from here. */
const TWO_LINES = 38;

const BLOCK =
  "absolute m-0 box-border overflow-hidden rounded-[10px] px-2 text-start font-sans text-caption";

export function TeamHours({
  label,
  opensAt,
  place,
  fromHour,
  hours,
  nowMinute,
  columns,
}: TeamHoursProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const placed = useRef<string | null>(null);
  useLayoutEffect(() => {
    const box = scroller.current;
    if (!box || placed.current === place) return;
    const isFirst = placed.current === null;
    placed.current = place;
    const top = (opensAt - fromHour) * HOUR;
    const end = box.scrollTop + box.clientHeight - HEAD;
    // A press on a spot that is in view moves nothing.
    if (isFirst || top < box.scrollTop || top + HOURS_IN_VIEW * HOUR > end) box.scrollTop = top;
  }, [place, opensAt, fromHour]);
  const topOf = (minute: number) => ((minute - fromHour * 60) / 60) * HOUR;
  const boxOf = ({ startMinute, minutes }: Placed) => ({
    insetBlockStart: topOf(startMinute) + 1,
    blockSize: Math.max((minutes / 60) * HOUR - 2, LOWEST),
  });
  const lastMinute = (fromHour + hours.length - 1) * 60 - STEP;
  const minuteAt = (top: number) =>
    Math.min(fromHour * 60 + Math.floor((top / HOUR) * (60 / STEP)) * STEP, lastMinute);
  const height = (hours.length - 1) * HOUR + 12;
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset draws its own frame
    <div
      ref={scroller}
      role="group"
      aria-label={label}
      // The names stay over the hours, and what takes the focus stops under them.
      style={{ scrollPaddingBlockStart: HEAD }}
      className="flex min-h-0 flex-1 max-w-full overflow-auto font-sans [scrollbar-color:var(--color-border-strong)_transparent] [scrollbar-width:thin]"
    >
      <div aria-hidden="true" className="sticky start-0 z-[4] w-14 shrink-0 self-start bg-bg-page">
        <div className="sticky top-0 z-[1] bg-bg-page" style={{ blockSize: HEAD }} />
        <div className="relative" style={{ blockSize: height }}>
          {hoursFrom(fromHour, hours).map(({ at, words }, index) => (
            <span
              key={at}
              style={{ insetBlockStart: index * HOUR }}
              className={cn(
                "absolute end-2.5 text-caption font-[400] whitespace-nowrap text-text-tertiary",
                index === 0 ? "" : "-translate-y-1/2",
              )}
            >
              {words}
            </span>
          ))}
        </div>
      </div>
      <div className="relative flex flex-[1_0_auto] self-start">
        {columns.map((column) => (
          <Column key={column.id} {...{ column, height, topOf, boxOf, minuteAt }} />
        ))}
        {nowMinute === null ? null : (
          <span
            aria-hidden="true"
            style={{ insetBlockStart: HEAD + topOf(nowMinute) }}
            className="pointer-events-none absolute inset-x-0 z-0 h-0.5 rounded-full bg-text-primary before:absolute before:-start-1 before:-top-[3px] before:size-2 before:rounded-full before:bg-text-primary"
          />
        )}
      </div>
    </div>
  );
}

const HEAD = 56;
/** A press on the day lands on a half hour. */
const STEP = 30;
const NEW = "inset-x-1 z-[2] flex flex-col justify-center border-2 border-action-primary";

/** The name with its box, or only the name of the person's own column, and the line under it. */
function Name({ column: { name, fullName, isPicked, onName, line } }: { column: TeamHoursColumn }) {
  const words = (
    <span
      data-pick=""
      className={cn(
        "min-w-0 truncate text-label",
        isPicked ? "text-text-link" : "text-text-primary",
      )}
    >
      {name}
    </span>
  );
  return (
    <div className="flex h-12 flex-col justify-center text-center">
      {onName ? (
        <Tooltip words={fullName}>
          {/* biome-ignore lint/a11y/useSemanticElements: a native box can't hold the name */}
          <button
            type="button"
            role="checkbox"
            aria-checked={isPicked}
            onClick={onName}
            // It is in view already: the focus must not move the hours.
            style={{ scrollMarginBlockStart: -HEAD }}
            className="m-0 box-border flex w-full min-w-0 cursor-pointer items-center justify-center gap-2 rounded-control border-0 bg-transparent p-0.5 font-sans outline-none hover:bg-bg-selected focus-visible:ring-4 focus-visible:ring-focus-ring"
          >
            <span
              aria-hidden="true"
              className={cn(
                "box-border flex size-[18px] shrink-0 items-center justify-center rounded-[5px] border border-solid text-text-on-action",
                isPicked ? "border-fg-brand bg-fg-brand" : "border-border-strong bg-bg-surface",
              )}
            >
              {isPicked ? <Icon name="check" size={12} /> : null}
            </span>
            {words}
          </button>
        </Tooltip>
      ) : (
        <span className="flex justify-center p-0.5">{words}</span>
      )}
      <Tooltip words={line} onlyIfCut>
        <span className="block truncate px-1 text-caption font-[400] text-text-secondary">
          {line}
        </span>
      </Tooltip>
    </div>
  );
}

function Column({
  column,
  height,
  topOf,
  boxOf,
  minuteAt,
}: {
  column: TeamHoursColumn;
  height: number;
  topOf: (minute: number) => number;
  boxOf: (placed: Placed) => { insetBlockStart: number; blockSize: number };
  minuteAt: (top: number) => number;
}) {
  const { name, onTime, jobs, picked, take } = column;
  const topFor = (minute: number) =>
    topUnder(minute, jobs, { topOf, hour: HOUR, lowest: LOWEST }) + 1;
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset draws its own frame
    <div role="group" aria-label={name} className="min-w-0 flex-[1_0_116px]">
      <div style={{ blockSize: HEAD }} className="sticky top-0 z-[3] bg-bg-page px-1">
        <Name column={column} />
      </div>
      {/* biome-ignore lint/a11y/noStaticElementInteractions: for the mouse; keys have the names and When */}
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: as above */}
      <div
        style={{
          blockSize: height,
          backgroundImage: `repeating-linear-gradient(to bottom, transparent 0 ${HOUR - 1}px, var(--color-border-default) ${HOUR - 1}px ${HOUR}px)`,
        }}
        onClick={(event) => {
          // A job that is there is not an empty place.
          if (!onTime || (event.target as Element).closest("li, [data-picked], button")) return;
          const top = event.clientY - event.currentTarget.getBoundingClientRect().top;
          onTime(minuteAt(top));
        }}
        className={cn(
          "relative mx-1 overflow-hidden rounded-card bg-bg-surface",
          onTime && "cursor-pointer hover:bg-bg-hover",
        )}
      >
        <ul className="m-0 list-none p-0">
          {jobs.map((job) => (
            <Job key={job.id} job={job} box={boxOf(job)} />
          ))}
        </ul>
        {picked ? (
          <div
            data-picked=""
            style={{ ...boxOf(picked), insetBlockStart: topFor(picked.startMinute) }}
            className={cn(
              BLOCK,
              NEW,
              picked.isDraft
                ? "border-dashed bg-bg-surface text-text-link"
                : "border-solid bg-action-primary text-text-on-action ring-2 ring-bg-surface ring-inset",
            )}
          >
            <span className="truncate font-[600]">{picked.words}</span>{" "}
            {picked.line ? (
              <span
                className={cn(
                  "truncate font-[400]",
                  boxOf(picked).blockSize < TWO_LINES && "sr-only",
                )}
              >
                {picked.line}
              </span>
            ) : null}
          </div>
        ) : null}
        {take && !picked ? (
          <button
            type="button"
            onClick={take.onPress}
            style={{ ...boxOf(take), insetBlockStart: topFor(take.startMinute) }}
            className={cn(
              BLOCK,
              NEW,
              "cursor-pointer items-center border border-dashed bg-status-info-bg font-[600] text-text-link outline-none hover:bg-bg-brand-selected focus-visible:ring-4 focus-visible:ring-focus-ring",
            )}
          >
            {take.words}
          </button>
        ) : null}
      </div>
    </div>
  );
}

function Job({
  job: { title, line, color, isOver, lane },
  box,
}: {
  job: TeamHoursJob;
  box: { insetBlockStart: number; blockSize: number };
}) {
  return (
    <li
      style={{
        ...box,
        insetInlineStart: `calc(${(lane.lane / lane.of) * 100}% + 4px)`,
        inlineSize: `calc(${100 / lane.of}% - 8px)`,
      }}
      className={cn(
        BLOCK,
        "z-[1] py-0.5",
        isOver
          ? STEP_TINT[color === "done" ? "done" : "waiting"]
          : cn(STEP_FILL[color], "text-step-on"),
      )}
    >
      <Tooltip words={title} more={line}>
        <span className="block truncate font-[600]">{title}</span>
      </Tooltip>{" "}
      <span className={cn("block truncate font-[400]", box.blockSize < TWO_LINES && "sr-only")}>
        {line}
      </span>
    </li>
  );
}
