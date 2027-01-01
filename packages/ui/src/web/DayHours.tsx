// Web DayHours (design/v4/servlex-look/15-web-owner-alone.webp): one person's day by the hour, for a business
// of one. Each job is as long as it takes, in its step's color. Two at the same time share the width. A free
// hour is only its line until it is pointed at (B953). All 24 hours scroll in its own box (B954).
import type { StepColor } from "@jovi/shared";
import { useLayoutEffect, useRef } from "react";
import { cn } from "./cn";
import { hoursFrom, topUnder } from "./day-place";
import { Icon } from "./Icon";
import { STEP_FILL } from "./step-classes";

export type DayHoursJob = {
  id: string;
  /** From the day's midnight. */
  startMinute: number;
  minutes: number;
  title: string;
  /** "Rekey, 11:30 AM". */
  line: string;
  color: StepColor;
  lane: { lane: number; of: number };
  onOpen: () => void;
};

/** A free hour: a press starts a job there. */
export type DayHoursSpot = {
  startMinute: number;
  minutes: number;
  /** "Add a job at 2:00 PM" */
  words: string;
  onPress: () => void;
};

export type DayHoursProps = {
  /** "Your day". */
  label: string;
  /** The day shown: another one opens at its own hour. */
  day: string;
  /** The hour at the top when a day opens. */
  opensAt: number;
  fromHour: number;
  /** "8 AM" and on, the end of the last hour too. */
  hours: readonly string[];
  /** From the day's midnight; null: not in the hours shown. */
  nowMinute: number | null;
  jobs: readonly DayHoursJob[];
  spots?: readonly DayHoursSpot[];
};

const HOUR = 52;
/** A title and its line fit in it. */
const LOWEST = 44;
/** One line of words. */
const LINE = 22;
/** The last hour's words stand half under its line. */
const FOOT = 20;

export function DayHours({
  label,
  day,
  opensAt,
  fromHour,
  hours,
  nowMinute,
  jobs,
  spots = [],
}: DayHoursProps) {
  const scroller = useRef<HTMLElement>(null);
  const opened = useRef<string | null>(null);
  // Once for a day: the clock or a new read leaves the hours where the person put them.
  useLayoutEffect(() => {
    if (!scroller.current || opened.current === day) return;
    opened.current = day;
    scroller.current.scrollTop = (opensAt - fromHour) * HOUR;
  });
  const topOf = (minute: number) => ((minute - fromHour * 60) / 60) * HOUR;
  const shownSpots = spots
    .map((spot) => {
      const top = topUnder(spot.startMinute, jobs, { topOf, hour: HOUR, lowest: LOWEST });
      return { ...spot, top, height: topOf(spot.startMinute + spot.minutes) - top - 2 };
    })
    // Too thin for its words, beside a short job.
    .filter(({ height }) => height >= LINE);
  return (
    <section
      ref={scroller}
      aria-label={label}
      // biome-ignore lint/a11y/noNoninteractiveTabindex: what scrolls is moved with the arrow keys
      tabIndex={0}
      className="m-0 min-h-0 overflow-y-auto rounded-control font-sans outline-none focus-visible:ring-4 focus-visible:ring-focus-ring [scrollbar-color:var(--color-border-strong)_transparent] [scrollbar-width:thin]"
    >
      <div className="relative" style={{ blockSize: (hours.length - 1) * HOUR + FOOT }}>
        <div aria-hidden="true">
          {hoursFrom(fromHour, hours).map(({ at, words }) => (
            <div
              key={at}
              style={{ insetBlockStart: topOf(at * 60) }}
              className="absolute inset-x-0 flex items-center gap-2"
            >
              <span className="w-12 shrink-0 text-end text-caption font-[400] whitespace-nowrap text-text-tertiary">
                {words}
              </span>
              <span className="flex-1 border-0 border-t border-solid border-border-default" />
            </div>
          ))}
          {nowMinute === null ? null : (
            <span
              style={{ insetBlockStart: topOf(nowMinute) + 8 }}
              className="absolute start-14 end-0 h-0.5 rounded-full bg-text-primary before:absolute before:-start-1 before:-top-[3px] before:size-2 before:rounded-full before:bg-text-primary before:content-['']"
            />
          )}
        </div>
        <ul className="absolute start-14 end-0 top-2 m-0 list-none p-0">
          {shownSpots.map(({ startMinute, top, height, words, onPress }) => (
            <li key={startMinute}>
              <button
                type="button"
                onClick={onPress}
                style={{
                  insetBlockStart: top + 1,
                  blockSize: height,
                }}
                className="absolute inset-x-0 m-0 box-border flex cursor-pointer items-center gap-1.5 overflow-hidden rounded-control border-0 bg-bg-brand-selected px-2.5 py-0 text-start font-sans text-caption text-text-link opacity-0 outline-none hover:opacity-100 focus-visible:opacity-100 focus-visible:ring-4 focus-visible:ring-focus-ring focus-visible:ring-inset active:opacity-100 [@media(hover:none)]:bg-transparent [@media(hover:none)]:opacity-100"
              >
                <Icon name="plus" size={14} />
                {/* Nothing points on a touch screen: there each hour shows its plus. */}
                <span className="truncate [@media(hover:none)]:sr-only">{words}</span>
              </button>
            </li>
          ))}
          {jobs.map(({ id, startMinute, minutes, title, line, color, lane, onOpen }) => (
            <li key={id}>
              <button
                type="button"
                onClick={onOpen}
                style={{
                  insetBlockStart: topOf(startMinute) + 1,
                  blockSize: Math.max((minutes / 60) * HOUR - 2, LOWEST),
                  insetInlineStart: `${(lane.lane / lane.of) * 100}%`,
                  inlineSize: `${100 / lane.of}%`,
                }}
                className={cn(
                  "absolute m-0 box-border flex cursor-pointer flex-col items-start overflow-hidden rounded-control border-0 px-2.5 py-1 text-start font-sans text-step-on outline-none hover:opacity-90 focus-visible:ring-4 focus-visible:ring-focus-ring",
                  STEP_FILL[color],
                )}
              >
                <span className="block w-full truncate text-label leading-[18px]">{title}</span>
                <span className="block w-full truncate text-caption font-[400]">{line}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
