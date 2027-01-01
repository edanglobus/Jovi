// Web CalendarDay (design v4 web-calendar-day): the hours at the start and a column per tech, each
// job placed by its time. It scrolls in its own box, under the names and beside the hours, and opens
// at the current time.
import { type RefObject, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Avatar } from "./Avatar";
import {
  BLOCK_GAP,
  blockHeight,
  type CalendarBlock,
  CalendarBlockView,
  HOUR_HEIGHT,
  PLAIN_HOUR_HEIGHT,
} from "./CalendarBlock";
import { type CalendarGroupWords, CalendarJobsMenu } from "./CalendarJobsMenu";
import { CalendarStepBlock, stepLook } from "./CalendarStepBlock";
import { type CalendarGroup, calendarParts, isGroup } from "./calendar-groups";
import { cn } from "./cn";
import { hoursFrom } from "./day-place";
import { Tooltip } from "./Tooltip";

export type CalendarSlot = { startMinute: number; minutes: number; onPick: () => void };

export type CalendarDayColumn = {
  id: string;
  /** The tech, or "Needs a tech". */
  name: string;
  /** "2 jobs, free until 5:15" */
  line: string;
  /** In a narrow column: "Chris", "Free 11:30". */
  short?: { name: string; line: string } | undefined;
  /** Free this minute: their line is green. */
  isFree?: boolean | undefined;
  /** A tech: their Avatar before the name. */
  isPerson: boolean;
  /** Whose Avatar, when `name` is "You". */
  fullName?: string | undefined;
  /** Blocks that would cover each other share the width. */
  blocks: readonly (CalendarBlock & { lane: { lane: number; of: number } })[];
  /** Free spans under the blocks: a press starts something there. For the mouse and touch only, so
   * the page needs a button that does the same. */
  slots?: readonly CalendarSlot[] | undefined;
  /** Where the job of an open assign would land. */
  preview?: { startMinute: number; minutes: number; title: string; line: string } | undefined;
};

export type CalendarDayProps = {
  /** Names the grid: "Tuesday, December 22". */
  label: string;
  /** The first hour, 0 to 23. */
  fromHour: number;
  /** "8 AM" and on, the end of the last hour too. */
  hours: readonly string[];
  /** The hour at the top when a day opens. */
  opensAt: number;
  /** Today only. */
  now?: { minute: number; label: string } | undefined;
  columns: readonly CalendarDayColumn[];
  /** The new look: the names on the page over one gray plane, no lines between the techs. */
  isPlain?: boolean | undefined;
  /** In the new look: what several jobs in one block are called. */
  groupWords?: CalendarGroupWords | undefined;
  /** As high as its box, which has a height: a short day has higher hours. */
  isFull?: boolean | undefined;
};

/** "3 done" is one line. */
const GROUP_LINE = 20;
const HEAD_HEIGHT = 68;
/** The first hour's words sit under the head's line, not on it. */
const FIRST_LABEL_TOP = 12;
/** Under the last hour's line, for its words. */
const FOOT = 20;
/** An hour this close to the now line would touch its words. */
const NOW_ROOM_MINUTES = 18;
/** Room for a status and Assign tech side by side. "Needs a tech" and three techs fit a 1280 px window. */
const COLUMN_WIDTH = 216;
/** In the new look five people fit a tablet: a name and a time each. */
const PLAIN_WIDTH = 92;
/** Narrower than this a column has no room for an Avatar and what the work is. */
const NARROW = 150;
/** Side by side: a name and a dot, so two overlapping jobs hardly widen their column. */
const LANE_WIDTH = 124;
/** "12:02 PM" on the now line is the widest. */
const HOURS_WIDTH = 72;

/** The height of an hour: more than the least when the whole day fits the box with room to spare. */
export const hourHeightIn = (boxHeight: number, hours: number, least = HOUR_HEIGHT): number =>
  Math.max(least, Math.floor((boxHeight - HEAD_HEIGHT - FOOT) / Math.max(hours, 1)));

/** Zero while it is not known. */
function useBoxSize(box: RefObject<HTMLDivElement | null>, isFull: boolean) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const shown = box.current;
    if (!shown || !isFull || typeof ResizeObserver === "undefined") return;
    const read = () => setSize({ width: shown.clientWidth, height: shown.clientHeight });
    read();
    const sizes = new ResizeObserver(read);
    sizes.observe(shown);
    return () => sizes.disconnect();
  }, [box, isFull]);
  return size;
}

export function CalendarDay({
  label,
  fromHour,
  hours,
  opensAt,
  now,
  columns,
  isPlain = false,
  groupWords,
  isFull = false,
}: CalendarDayProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const { width, height } = useBoxSize(scroller, isFull);
  const least = isPlain ? PLAIN_HOUR_HEIGHT : HOUR_HEIGHT;
  const hourHeight = isFull ? hourHeightIn(height, hours.length - 1, least) : least;
  // All are as wide; with many people they scroll.
  const columnWidth =
    width > 0 ? Math.max(PLAIN_WIDTH, (width - HOURS_WIDTH) / Math.max(columns.length, 1)) : 0;
  const topOf = (minute: number) => ((minute - fromHour * 60) / 60) * hourHeight;
  const blocks = columns.flatMap((column) => column.blocks);
  // A short job at the end of the day is taller than its time.
  const bodyHeight = Math.max(
    (hours.length - 1) * hourHeight + FOOT,
    ...blocks.map((one) => topOf(one.startMinute) + blockHeight(one, hourHeight) + 2 * BLOCK_GAP),
  );
  const shownNow =
    now && topOf(now.minute) >= 0 && now.minute <= (fromHour + hours.length - 1) * 60 ? now : null;
  // Once per day shown: a new read of the same day, or the clock, leaves the page where the person put it.
  const placed = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (!scroller.current || placed.current === label) return;
    placed.current = label;
    // The hour's words are half over its line.
    scroller.current.scrollTop = opensAt > fromHour ? topOf(opensAt * 60) - FIRST_LABEL_TOP : 0;
  });
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset is for form fields
    <div
      ref={scroller}
      role="group"
      aria-label={label}
      // What takes the focus stops beside the hours and under the names, never behind them.
      style={{ scrollPaddingBlockStart: HEAD_HEIGHT, scrollPaddingInlineStart: HOURS_WIDTH }}
      // The page's title and toolbar are over it.
      className={cn(
        isFull ? "h-full" : "max-h-[max(400px,calc(100dvh-200px))]",
        "overflow-auto rounded-card bg-bg-card font-sans",
        isPlain ? "box-border pictured:px-2" : "border border-solid border-border-default",
      )}
    >
      <div className="relative flex min-w-fit">
        {shownNow ? (
          // Before the columns in the page, so every job is over it.
          <div
            aria-hidden="true"
            data-now-minute={shownNow.minute}
            style={{ insetBlockStart: HEAD_HEIGHT + topOf(shownNow.minute) }}
            className={cn(
              "absolute inset-x-0 bg-text-primary",
              isPlain ? "z-[1] h-0.5 rounded-full" : "h-px",
            )}
          />
        ) : null}
        <div
          style={{ inlineSize: HOURS_WIDTH }}
          className="sticky start-0 z-[3] shrink-0 bg-bg-surface"
        >
          <div
            style={{ blockSize: HEAD_HEIGHT }}
            className={cn(
              "sticky top-0 z-[1] box-border border-0 bg-bg-surface",
              !isPlain && "border-b border-solid border-border-default",
            )}
          />
          {hoursFrom(fromHour, hours).map(({ at, words }) =>
            shownNow && Math.abs(at * 60 - shownNow.minute) < NOW_ROOM_MINUTES ? null : (
              <span
                key={at}
                style={{ insetBlockStart: HEAD_HEIGHT + (topOf(at * 60) || FIRST_LABEL_TOP) }}
                className="absolute end-3 -translate-y-1/2 text-caption font-[400] whitespace-nowrap text-text-quaternary"
              >
                {words}
              </span>
            ),
          )}
          {shownNow ? (
            <span
              style={{ insetBlockStart: HEAD_HEIGHT + topOf(shownNow.minute) }}
              className="absolute end-1 -translate-y-1/2 rounded-full bg-text-primary px-1.5 text-[11px] leading-5 font-[600] whitespace-nowrap text-text-on-action tabular-nums"
            >
              {shownNow.label}
            </span>
          ) : null}
        </div>
        {columns.map((column) => (
          <Column
            key={column.id}
            {...{ column, bodyHeight, hourHeight, topOf, isPlain, groupWords }}
            width={isPlain ? columnWidth : 0}
          />
        ))}
      </div>
    </div>
  );
}

function Column({
  column,
  bodyHeight,
  hourHeight,
  topOf,
  isPlain,
  groupWords,
  width,
}: {
  column: CalendarDayColumn;
  bodyHeight: number;
  hourHeight: number;
  topOf: (minute: number) => number;
  isPlain: boolean;
  groupWords: CalendarGroupWords | undefined;
  /** In px; 0 while not known. */
  width: number;
}) {
  const { blocks, preview, slots = [] } = column;
  const lanes = Math.max(1, ...blocks.map((one) => one.lane.of));
  const isNarrow = width > 0 && width < NARROW;
  const parts = groupWords ? calendarParts(blocks, width) : blocks;
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset is for form fields
    <div
      role="group"
      aria-label={column.name}
      data-column={column.name}
      // No stop: it holds the focus of a pressed slot, so closing what that opened comes back here.
      tabIndex={-1}
      style={{ minInlineSize: isPlain ? PLAIN_WIDTH : Math.max(COLUMN_WIDTH, lanes * LANE_WIDTH) }}
      className={cn(
        // The same width each, however long a name is.
        isPlain && "basis-0",
        "min-w-0 flex-1 outline-none focus-visible:ring-4 focus-visible:ring-focus-ring focus-visible:ring-inset",
        !isPlain && "border-0 border-s border-solid border-border-default",
      )}
    >
      <div
        data-head=""
        style={{ blockSize: HEAD_HEIGHT }}
        className={cn(
          "sticky top-0 z-[2] box-border flex items-center gap-2.5 border-0 bg-bg-surface",
          isNarrow ? "px-2" : "px-3",
          !isPlain && "border-b border-solid border-border-default",
        )}
      >
        <CalendarHead
          name={(isNarrow && column.short?.name) || column.name}
          line={(isNarrow && column.short?.line) || column.line}
          isPerson={column.isPerson && !isNarrow}
          isNoTech={!column.isPerson}
          isFree={column.isFree}
          fullName={column.fullName}
          isPlain={isPlain}
        />
      </div>
      <div
        style={{
          blockSize: bodyHeight,
          backgroundImage: `repeating-linear-gradient(to bottom, transparent 0 ${hourHeight - 1}px, var(${isPlain ? "--color-border-default" : "--color-bg-selected"}) ${hourHeight - 1}px ${hourHeight}px)`,
        }}
        className={cn("relative", isPlain && "bg-bg-page")}
      >
        <div aria-hidden="true">
          {slots.map((slot) => (
            // biome-ignore lint/a11y/noStaticElementInteractions: hidden from screen readers; the page has the button
            // biome-ignore lint/a11y/useKeyWithClickEvents: a shortcut for the mouse and touch, never focused
            <div
              key={slot.startMinute}
              data-slot=""
              data-start-minute={slot.startMinute}
              data-minutes={slot.minutes}
              onClick={slot.onPick}
              style={{
                insetBlockStart: topOf(slot.startMinute),
                blockSize: (slot.minutes / 60) * hourHeight,
              }}
              // The color stops over the hour's line; the press does not.
              className="absolute inset-x-0 box-border cursor-pointer bg-clip-content pb-px hover:bg-bg-hover"
            />
          ))}
        </div>
        {parts.map((part) =>
          isGroup(part) ? (
            groupWords && (
              <Group
                key={part.id}
                {...{ group: part, hourHeight, words: groupWords, name: column.name }}
                top={topOf(part.startMinute)}
              />
            )
          ) : (
            <Block
              key={part.id}
              {...{ block: part, lane: part.lane, hourHeight }}
              isNarrow={width > 0 && width / part.lane.of < NARROW}
              top={topOf(part.startMinute)}
            />
          ),
        )}
        {preview ? <Preview {...{ preview, hourHeight }} top={topOf(preview.startMinute)} /> : null}
      </div>
    </div>
  );
}

type Lane = { lane: number; of: number };
const laneStyle = ({ lane, of }: Lane, top: number, blockSize: number) => ({
  insetBlockStart: top + BLOCK_GAP,
  blockSize,
  insetInlineStart: `calc(${(lane / of) * 100}% + 3px)`,
  inlineSize: `calc(${100 / of}% - 6px)`,
});

/** The one with the most to do about it gives the color. */
const COLORS = ["late", "needsTech", "waiting", "onTheWay", "arrived", "accepted"] as const;
const groupStep = (jobs: readonly CalendarBlock[]) => {
  // A done one comes last: it is not in the list.
  const rank = ({ step }: CalendarBlock) =>
    COLORS.findIndex((color) => color === step?.color) + 1 || COLORS.length + 1;
  return [...jobs].sort((a, b) => rank(a) - rank(b))[0]?.step;
};

/** Jobs at the same time as one block; a press shows them. */
function Group({
  group,
  top,
  hourHeight,
  words,
  name,
}: {
  group: CalendarGroup;
  top: number;
  hourHeight: number;
  words: CalendarGroupWords;
  name: string;
}) {
  const { jobs, kind, lane, minutes } = group;
  const isDone = kind === "done";
  const step = groupStep(jobs);
  const height = isDone ? GROUP_LINE : (minutes / 60) * hourHeight - 2 * BLOCK_GAP;
  return (
    <div className="absolute z-[1] flex" style={laneStyle(lane, top, height)}>
      <CalendarJobsMenu
        words={(isDone ? words.done : words.jobs)(jobs.length)}
        line={isDone ? undefined : jobs[0]?.time}
        name={name}
        jobs={jobs.map(({ id, title, time = "", onOpen }) => ({ id, title, time, onOpen }))}
        className={cn("min-w-0 flex-1", isDone ? "py-0.5" : "py-[5px]", step && stepLook(step))}
      />
    </div>
  );
}

function Block({
  block,
  top,
  hourHeight,
  lane,
  isNarrow,
}: {
  block: CalendarBlock;
  top: number;
  hourHeight: number;
  lane: Lane;
  isNarrow: boolean;
}) {
  const { id, title, line, time, step, onOpen, startMinute, minutes } = block;
  if (!step) return <CalendarBlockView block={block} top={top} lane={lane} />;
  return (
    <CalendarStepBlock
      {...{ id, title, step, onOpen }}
      line={(isNarrow && time) || line}
      {...(isNarrow && { more: line })}
      data-start-minute={startMinute}
      data-minutes={minutes}
      data-lane={`${lane.lane}/${lane.of}`}
      // Over the now line, as drawn.
      className="absolute z-[1]"
      style={laneStyle(lane, top, blockHeight(block, hourHeight))}
    />
  );
}

/** The name over its line, after a tech's Avatar: a Day column's and a Week row's head. */
export function CalendarHead({
  name,
  line,
  isPerson,
  isNoTech = !isPerson,
  fullName = name,
  isFree = false,
  isPlain = false,
}: Pick<CalendarDayColumn, "name" | "line" | "isPerson" | "fullName" | "isFree"> & {
  isPlain?: boolean | undefined;
  /** The jobs nobody has; a narrow column leaves out the Avatar of a person too. */
  isNoTech?: boolean;
}) {
  return (
    <>
      {isPerson ? (
        // The name is beside it.
        <span aria-hidden="true" className="flex max-[600px]:hidden">
          <Avatar name={fullName} className="bg-bg-selected text-text-tertiary" />
        </span>
      ) : null}
      <div className="min-w-0">
        <Tooltip words={name} onlyIfCut>
          <p
            className={cn(
              "m-0 truncate text-[15px] leading-5 font-[600]",
              isPlain && isNoTech ? "text-step-needs-tech-text" : "text-text-primary",
            )}
          >
            {name}
          </p>
        </Tooltip>{" "}
        <Tooltip words={line} onlyIfCut>
          <p
            className={cn(
              "m-0 truncate text-[13px] leading-[18px] font-[400]",
              isFree ? "text-step-done-text" : "text-text-tertiary",
            )}
          >
            {line}
          </p>
        </Tooltip>
      </div>
    </>
  );
}

/** Dashed, over the tech's other jobs; the drawer says the same in words. Its column may be out of
 * sight beside that drawer, so it comes into view. */
function Preview({
  preview,
  top,
  hourHeight,
}: {
  preview: NonNullable<CalendarDayColumn["preview"]>;
  top: number;
  hourHeight: number;
}) {
  const block = useRef<HTMLDivElement>(null);
  useEffect(() => {
    block.current?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }, []);
  return (
    <div
      ref={block}
      data-preview=""
      data-start-minute={preview.startMinute}
      data-minutes={preview.minutes}
      aria-hidden="true"
      style={{
        insetBlockStart: top + BLOCK_GAP,
        minBlockSize: (preview.minutes / 60) * hourHeight - 2 * BLOCK_GAP,
      }}
      className="pointer-events-none absolute inset-x-[7px] box-border rounded-control border border-dashed border-fg-brand bg-bg-brand-selected px-3 py-2 text-text-link"
    >
      <p className="m-0 truncate text-label">{preview.title}</p>{" "}
      <p className="m-0 truncate text-[13px] leading-[18px]">{preview.line}</p>
    </div>
  );
}
