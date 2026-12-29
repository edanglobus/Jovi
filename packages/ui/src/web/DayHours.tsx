// Web DayHours (design/v4/servlex-look/15-web-owner-alone.webp): one person's day by the hour, for a business
// of one. Each job is as long as it takes, in its step's color. Two at the same time share the width.
import type { StepColor } from "@jovi/shared";
import { cn } from "./cn";
import { topUnder } from "./day-place";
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

/** Free hours: a press starts a job there. */
export type DayHoursSpot = {
  startMinute: number;
  minutes: number;
  /** "Free from 3:45 PM" */
  words: string;
  onPress: () => void;
};

export type DayHoursProps = {
  /** "Your day". */
  label: string;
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

export function DayHours({ label, fromHour, hours, nowMinute, jobs, spots = [] }: DayHoursProps) {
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
      aria-label={label}
      className="relative m-0 font-sans"
      style={{ blockSize: (hours.length - 1) * HOUR + 16 }}
    >
      <div aria-hidden="true">
        {hours.map((hour, index) => (
          <div
            key={hour}
            style={{ insetBlockStart: index * HOUR }}
            className="absolute inset-x-0 flex items-center gap-2"
          >
            <span className="w-12 shrink-0 text-end text-caption font-[400] whitespace-nowrap text-text-tertiary">
              {hour}
            </span>
            <span className="flex-1 border-0 border-t border-solid border-border-default" />
          </div>
        ))}
        {nowMinute === null ? null : (
          <span
            style={{ insetBlockStart: topOf(nowMinute) + 8 }}
            className="absolute start-14 end-0 h-0.5 rounded-full bg-text-primary"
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
              className="absolute inset-x-0 m-0 box-border flex cursor-pointer items-start overflow-hidden rounded-control border border-dashed border-border-strong bg-bg-page px-2.5 py-0.5 text-start font-sans text-caption font-[400] text-text-secondary outline-none hover:border-border-brand hover:bg-bg-brand-selected hover:text-text-link focus-visible:ring-4 focus-visible:ring-focus-ring"
            >
              <span className="truncate">{words}</span>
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
    </section>
  );
}
