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
} from "./CalendarBlock";
import { CalendarStepBlock } from "./CalendarStepBlock";
import { cn } from "./cn";
import { Tooltip } from "./Tooltip";

export type CalendarSlot = { startMinute: number; minutes: number; onPick: () => void };

export type CalendarDayColumn = {
  id: string;
  /** The tech, or "Needs a tech". */
  name: string;
  /** "2 jobs, free until 5:15" */
  line: string;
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
  /** Today only. */
  now?: { minute: number; label: string } | undefined;
  columns: readonly CalendarDayColumn[];
  /** The new look: the names on the page over one gray plane, no lines between the techs. */
  isPlain?: boolean | undefined;
  /** As high as its box, which has a height: a short day has higher hours. */
  isFull?: boolean | undefined;
};

const HEAD_HEIGHT = 68;
/** The first hour's words sit under the head's line, not on it. */
const FIRST_LABEL_TOP = 12;
/** Under the last hour's line, for its words. */
const FOOT = 20;
/** An hour this close to the now line would touch its words. */
const NOW_ROOM_MINUTES = 18;
/** Room for a status and Assign tech side by side. "Needs a tech" and three techs fit a 1280 px window. */
const COLUMN_WIDTH = 216;
/** Side by side: a name and a dot, so two overlapping jobs hardly widen their column. */
const LANE_WIDTH = 124;
/** "12:02 PM" on the now line is the widest. */
const HOURS_WIDTH = 72;
/** Today opens this many hours before the current one. */
const HOURS_BEFORE_NOW = 2;

/** The height of an hour: more than the least when the whole day fits the box with room to spare. */
export const hourHeightIn = (boxHeight: number, hours: number): number =>
  Math.max(HOUR_HEIGHT, Math.floor((boxHeight - HEAD_HEIGHT - FOOT) / Math.max(hours, 1)));

function useHourHeight(box: RefObject<HTMLDivElement | null>, isFull: boolean, hours: number) {
  const [boxHeight, setBoxHeight] = useState(0);
  useLayoutEffect(() => {
    const shown = box.current;
    if (!shown || !isFull || typeof ResizeObserver === "undefined") return;
    setBoxHeight(shown.clientHeight);
    const sizes = new ResizeObserver(() => setBoxHeight(shown.clientHeight));
    sizes.observe(shown);
    return () => sizes.disconnect();
  }, [box, isFull]);
  return isFull ? hourHeightIn(boxHeight, hours) : HOUR_HEIGHT;
}

export function CalendarDay({
  label,
  fromHour,
  hours,
  now,
  columns,
  isPlain = false,
  isFull = false,
}: CalendarDayProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const hourHeight = useHourHeight(scroller, isFull, hours.length - 1);
  const topOf = (minute: number) => ((minute - fromHour * 60) / 60) * hourHeight;
  const blocks = columns.flatMap((column) => column.blocks);
  // A short job at the end of the day is taller than its time.
  const bodyHeight = Math.max(
    (hours.length - 1) * hourHeight + FOOT,
    ...blocks.map((one) => topOf(one.startMinute) + blockHeight(one, hourHeight) + 2 * BLOCK_GAP),
  );
  const shownNow =
    now && topOf(now.minute) >= 0 && now.minute <= (fromHour + hours.length - 1) * 60 ? now : null;
  // Once per day shown: a new read of the same day, or the clock, leaves the page where the person put
  // it. A read with an earlier job adds hours over it: the same hours stay in view.
  const placed = useRef<{ label: string; fromHour: number } | null>(null);
  useLayoutEffect(() => {
    if (!scroller.current) return;
    const before = placed.current;
    placed.current = { label, fromHour };
    if (before?.label === label) {
      scroller.current.scrollTop += (before.fromHour - fromHour) * hourHeight;
      return;
    }
    const hour = shownNow ? Math.floor(shownNow.minute / 60) - HOURS_BEFORE_NOW : fromHour;
    // The hour's words are half over its line.
    scroller.current.scrollTop = hour > fromHour ? topOf(hour * 60) - FIRST_LABEL_TOP : 0;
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
        "box-border overflow-auto rounded-card bg-bg-card font-sans",
        isPlain ? "pictured:px-2" : "border border-solid border-border-default",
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
          {hours.map((hour, index) =>
            shownNow &&
            Math.abs((fromHour + index) * 60 - shownNow.minute) < NOW_ROOM_MINUTES ? null : (
              <span
                key={hour}
                style={{ insetBlockStart: HEAD_HEIGHT + (index * hourHeight || FIRST_LABEL_TOP) }}
                className="absolute end-3 -translate-y-1/2 text-caption font-[400] whitespace-nowrap text-text-quaternary"
              >
                {hour}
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
          <Column key={column.id} {...{ column, bodyHeight, hourHeight, topOf, isPlain }} />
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
}: {
  column: CalendarDayColumn;
  bodyHeight: number;
  hourHeight: number;
  topOf: (minute: number) => number;
  isPlain: boolean;
}) {
  const { blocks, preview, slots = [] } = column;
  const lanes = Math.max(1, ...blocks.map((one) => one.lane.of));
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset is for form fields
    <div
      role="group"
      aria-label={column.name}
      data-column={column.name}
      // No stop: it holds the focus of a pressed slot, so closing what that opened comes back here.
      tabIndex={-1}
      style={{ minInlineSize: Math.max(COLUMN_WIDTH, lanes * LANE_WIDTH) }}
      className={cn(
        "flex-1 outline-none focus-visible:ring-4 focus-visible:ring-focus-ring focus-visible:ring-inset",
        !isPlain && "border-0 border-s border-solid border-border-default",
      )}
    >
      <div
        data-head=""
        style={{ blockSize: HEAD_HEIGHT }}
        className={cn(
          "sticky top-0 z-[2] box-border flex items-center gap-2.5 border-0 bg-bg-surface px-3",
          !isPlain && "border-b border-solid border-border-default",
        )}
      >
        <CalendarHead
          name={column.name}
          line={column.line}
          isPerson={column.isPerson}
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
        {blocks.map(({ lane, ...block }) => (
          <Block key={block.id} {...{ block, lane, hourHeight }} top={topOf(block.startMinute)} />
        ))}
        {preview ? <Preview {...{ preview, hourHeight }} top={topOf(preview.startMinute)} /> : null}
      </div>
    </div>
  );
}

function Block({
  block,
  top,
  hourHeight,
  lane,
}: {
  block: CalendarBlock;
  top: number;
  hourHeight: number;
  lane: { lane: number; of: number };
}) {
  const { id, title, line, step, onOpen, startMinute, minutes } = block;
  if (!step) return <CalendarBlockView block={block} top={top} lane={lane} />;
  return (
    <CalendarStepBlock
      {...{ id, title, line, step, onOpen }}
      data-start-minute={startMinute}
      data-minutes={minutes}
      data-lane={`${lane.lane}/${lane.of}`}
      // Over the now line, as drawn.
      className="absolute z-[1]"
      style={{
        insetBlockStart: top + BLOCK_GAP,
        blockSize: blockHeight(block, hourHeight),
        insetInlineStart: `calc(${(lane.lane / lane.of) * 100}% + 3px)`,
        inlineSize: `calc(${100 / lane.of}% - 6px)`,
      }}
    />
  );
}

/** The name over its line, after a tech's Avatar: a Day column's and a Week row's head. */
export function CalendarHead({
  name,
  line,
  isPerson,
  fullName = name,
  isPlain = false,
}: Pick<CalendarDayColumn, "name" | "line" | "isPerson" | "fullName"> & {
  isPlain?: boolean | undefined;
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
              isPlain && !isPerson ? "text-step-needs-tech-text" : "text-text-primary",
            )}
          >
            {name}
          </p>
        </Tooltip>{" "}
        <Tooltip words={line} onlyIfCut>
          <p className="m-0 truncate text-[13px] leading-[18px] font-[400] text-text-tertiary">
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
