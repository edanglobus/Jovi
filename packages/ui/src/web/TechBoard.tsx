// Web TechBoard: the day of the whole team at a glance, for a window with no room for CalendarDay's columns. A
// line per tech, a bar per job, the time now across them. A press on a tech picks them.
// Spec: agent-os/specs/2026-12-27-1930-calendar-and-jobs
import type { DayBar } from "@jovi/shared";
import { useState } from "react";
import type { CalendarStep } from "./CalendarBlock";
import { stepLook } from "./CalendarStepBlock";
import { cn } from "./cn";

/** `step`: in the new look, the bar has the color of its job. */
export type TechBoardBar = DayBar & { step?: Pick<CalendarStep, "color" | "isOver"> | undefined };

export type TechBoardLine = {
  /** Null: the jobs that need a tech, which can't be picked. */
  techId: string | null;
  name: string;
  isPicked: boolean;
  isOff: boolean;
  bars: readonly TechBoardBar[];
  /** Read aloud. */
  label: string;
};

export type TechBoardProps = {
  label: string;
  hours: readonly { text: string; at: number }[];
  /** Percent of the hours; null on another day. */
  now: number | null;
  lines: readonly TechBoardLine[];
  words: { everyone: string; off: string; all: string; fewer: string };
  /** Null: everyone. */
  onPick: (techId: string | null) => void;
};

/** With more, the rest wait for a press, so the jobs under it stay near. */
const MOST = 6;
const BAR_HEIGHT = 22;

const LINE =
  "m-0 box-border flex min-h-11 w-full items-center border-0 border-t border-solid border-border-default px-3.5 text-start font-sans";
const LINK =
  "m-0 cursor-pointer border-0 bg-transparent p-0 font-sans text-caption font-[600] text-text-link outline-none focus-visible:ring-4 focus-visible:ring-focus-ring";
const NAME = "w-[72px] shrink-0 truncate pe-2 text-body-small font-[500]";

export function TechBoard({ label, hours, now, lines, words, onPick }: TechBoardProps) {
  const [showsAll, setShowsAll] = useState(false);
  const hasMore = lines.length > MOST;
  // The picked one always shows, also when it is past the first ones.
  const shown =
    hasMore && !showsAll ? lines.filter((line, index) => index < MOST - 1 || line.isPicked) : lines;
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset is for form fields
    <div
      role="group"
      aria-label={label}
      className="overflow-hidden rounded-card border border-solid border-border-default bg-bg-card font-sans"
    >
      <div className="flex h-8 items-center px-3.5">
        <div className="w-[72px] shrink-0">
          {lines.some((line) => line.isPicked) ? (
            <button type="button" onClick={() => onPick(null)} className={cn(LINK, "h-8")}>
              {words.everyone}
            </button>
          ) : null}
        </div>
        <div aria-hidden="true" className="relative h-4 flex-1">
          {hours.map(({ text, at }) => (
            <span
              key={text}
              style={{ insetInlineStart: `${at}%` }}
              className="absolute text-[11px] leading-4 font-[500] whitespace-nowrap text-text-tertiary"
            >
              {text}
            </span>
          ))}
        </div>
      </div>
      {shown.map((line) => (
        <Line key={line.techId ?? "none"} {...{ line, hours, now, onPick }} off={words.off} />
      ))}
      {hasMore ? (
        <button
          type="button"
          onClick={() => setShowsAll(!showsAll)}
          className={cn(
            LINK,
            "min-h-11 w-full border-t border-solid border-border-default focus-visible:ring-inset",
          )}
        >
          {showsAll ? words.fewer : words.all}
        </button>
      ) : null}
    </div>
  );
}

function Line({
  line,
  hours,
  now,
  off,
  onPick,
}: Pick<TechBoardProps, "hours" | "now" | "onPick"> & { line: TechBoardLine; off: string }) {
  const { bars, isOff, isPicked, label, name, techId } = line;
  const track = (
    <span aria-hidden="true" className="relative h-11 flex-1">
      {hours.map(({ text, at }) => (
        <span
          key={text}
          style={{ insetInlineStart: `${at}%` }}
          className="absolute inset-y-0 w-px bg-bg-selected"
        />
      ))}
      {isOff && bars.length === 0 ? (
        <span className="absolute text-caption leading-[44px] text-text-tertiary">{off}</span>
      ) : null}
      {bars.map((bar) => (
        <Bar key={bar.id} bar={bar} />
      ))}
      {now === null ? null : (
        <span
          style={{ insetInlineStart: `${now}%` }}
          className="absolute inset-y-0 w-[1.5px] bg-text-primary"
        />
      )}
    </span>
  );
  if (techId === null) {
    return (
      <div className={LINE}>
        <span className="sr-only">{label}</span>
        <span aria-hidden="true" className={cn(NAME, "text-status-warning")}>
          {name}
        </span>
        {track}
      </div>
    );
  }
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={isPicked}
      onClick={() => onPick(isPicked ? null : techId)}
      className={cn(
        LINE,
        "cursor-pointer outline-none focus-visible:ring-4 focus-visible:ring-focus-ring focus-visible:ring-inset",
        isPicked ? "bg-bg-brand-subtle" : "bg-transparent hover:bg-bg-hover",
      )}
    >
      <span className={cn(NAME, isPicked ? "text-text-link" : nameColor(isOff))}>{name}</span>
      {track}
    </button>
  );
}

const nameColor = (isOff: boolean) => (isOff ? "text-text-tertiary" : "text-text-primary");

const LOOKS: Record<DayBar["look"], string> = {
  needs_tech: "border-dashed border-status-warning bg-bg-surface",
  active: "border-solid border-border-brand bg-border-brand",
  open: "border-solid border-text-quaternary bg-text-quaternary",
  done: "border-solid border-bg-selected bg-bg-selected",
};

function Bar({ bar: { lane, look, of, start, step, width } }: { bar: TechBoardBar }) {
  const height = BAR_HEIGHT / of;
  return (
    <span
      style={{
        insetInlineStart: `${start}%`,
        inlineSize: `${width}%`,
        blockSize: height - (of > 1 ? 1 : 0),
        insetBlockStart: 11 + lane * height,
      }}
      className={cn(
        "absolute box-border min-w-1.5 rounded-[5px]",
        step ? stepLook(step) : cn("border", LOOKS[look]),
      )}
    />
  );
}
