// Web TeamHours (design/v4/servlex-look/2-web-uses-its-width.webp): the day of each person side by side, to say who
// goes and when. A free spot is one press; a name picks the person for the time that is asked for.
import type { StepColor } from "@jovi/shared";
import { useLayoutEffect, useRef } from "react";
import { cn } from "./cn";
import { hoursFrom, topUnder } from "./day-place";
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
  /** A press on the name. */
  onName: () => void;
  /** Why there is no spot: "Not taking offers". */
  line?: string | undefined;
  jobs: readonly TeamHoursJob[];
  /** `words` are drawn, `label` is read aloud with whose it is. */
  spot?: (Placed & { words: string; label: string; onPress: () => void }) | undefined;
  /** The new job, where it lands. */
  picked?: (Placed & { words: string /** "11:15, 1 h" */; line?: string }) | undefined;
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
  const height = (hours.length - 1) * HOUR + 12;
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset draws its own frame
    <div
      ref={scroller}
      role="group"
      aria-label={label}
      // The names stay over the hours, and what takes the focus stops under them.
      style={{ scrollPaddingBlockStart: HEAD }}
      // The dialog's title, the words over it and the footer are around it.
      className="flex max-h-[max(280px,calc(100dvh-290px))] max-w-full overflow-auto font-sans [scrollbar-color:var(--color-border-strong)_transparent] [scrollbar-width:thin]"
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
      <div className="relative flex self-start rounded-sheet">
        {columns.map((column) => (
          <Column key={column.id} {...{ column, height, topOf, boxOf }} />
        ))}
        {nowMinute === null ? null : (
          <span
            aria-hidden="true"
            style={{ insetBlockStart: HEAD + topOf(nowMinute) }}
            className="pointer-events-none absolute inset-x-0 z-0 h-0.5 rounded-full bg-text-primary"
          />
        )}
      </div>
    </div>
  );
}

const HEAD = 52;

function Column({
  column: { name, fullName, isPicked, onName, line, jobs, spot, picked },
  height,
  topOf,
  boxOf,
}: {
  column: TeamHoursColumn;
  height: number;
  topOf: (minute: number) => number;
  boxOf: (placed: Placed) => { insetBlockStart: number; blockSize: number };
}) {
  const topFor = (minute: number) =>
    topUnder(minute, jobs, { topOf, hour: HOUR, lowest: LOWEST }) + 1;
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset draws its own frame
    <div role="group" aria-label={name} className="w-[112px] shrink-0">
      <div style={{ blockSize: HEAD }} className="sticky top-0 z-[3] bg-bg-page px-1">
        <Tooltip words={fullName}>
          {/* biome-ignore lint/a11y/useSemanticElements: a native box can't hold the name and the line */}
          <button
            type="button"
            role="checkbox"
            aria-checked={isPicked}
            onClick={onName}
            className={cn(
              "m-0 box-border flex h-11 w-full cursor-pointer items-center rounded-control border-0 bg-transparent px-1.5 text-center font-sans outline-none hover:bg-bg-selected focus-visible:ring-4 focus-visible:ring-focus-ring",
              isPicked && "bg-bg-brand-selected hover:bg-bg-brand-selected",
            )}
          >
            <span className="min-w-0 flex-1">
              <span
                data-pick=""
                className={cn(
                  "block truncate text-label",
                  isPicked ? "text-text-link" : "text-text-primary",
                )}
              >
                {name}
              </span>{" "}
              {line ? (
                <Tooltip words={line} onlyIfCut>
                  <span className="block truncate text-caption font-[400] text-text-secondary">
                    {line}
                  </span>
                </Tooltip>
              ) : null}
            </span>
          </button>
        </Tooltip>
      </div>
      <div
        style={{
          blockSize: height,
          backgroundImage: `repeating-linear-gradient(to bottom, transparent 0 ${HOUR - 1}px, var(--color-border-default) ${HOUR - 1}px ${HOUR}px)`,
        }}
        className="relative bg-bg-surface"
      >
        <ul className="m-0 list-none p-0">
          {jobs.map((job) => (
            <Job key={job.id} job={job} box={boxOf(job)} />
          ))}
        </ul>
        {spot ? (
          <button
            type="button"
            aria-label={spot.label}
            onClick={spot.onPress}
            style={{ insetBlockStart: topFor(spot.startMinute), blockSize: LOWEST }}
            className={cn(
              BLOCK,
              "inset-x-1 z-[2] flex cursor-pointer items-center justify-center border border-dashed border-text-link bg-bg-brand-selected text-text-link outline-none hover:border-solid focus-visible:ring-4 focus-visible:ring-focus-ring",
            )}
          >
            <span className="truncate">{spot.words}</span>
          </button>
        ) : null}
        {picked ? (
          <div
            data-picked=""
            style={{ ...boxOf(picked), insetBlockStart: topFor(picked.startMinute) }}
            className={cn(
              BLOCK,
              "inset-x-1 z-[2] flex flex-col justify-center bg-action-primary text-text-on-action ring-2 ring-focus-ring",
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
