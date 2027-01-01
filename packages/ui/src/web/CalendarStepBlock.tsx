// A job of the calendar in the Servlex look (design/v4/servlex-look/14-web.webp): one solid block in its step's
// color, the whole of it one button. The step's word is in the tooltip and for screen readers.
import { type CSSProperties, useId } from "react";
import type { CalendarStep } from "./CalendarBlock";
import { cn } from "./cn";
import { STEP_FILL, STEP_TINT } from "./step-classes";
import { Tooltip } from "./Tooltip";

/** The fill and the color of the words on it. */
export const stepLook = ({ color, isOver }: Pick<CalendarStep, "color" | "isOver">): string =>
  isOver ? STEP_TINT[color === "done" ? "done" : "waiting"] : cn(STEP_FILL[color], "text-step-on");

const LINE = "block w-full truncate text-caption leading-4 font-[400]";

export function CalendarStepBlock({
  id,
  title,
  line,
  step,
  isOneLine = false,
  more = line,
  onOpen,
  className,
  style,
  ...data
}: {
  id: string;
  title: string;
  /** "10:45, house lockout" */
  line: string;
  step: CalendarStep;
  /** In the week: the name, then `line` at the end. */
  isOneLine?: boolean;
  /** In the tooltip, when `line` is cut short. */
  more?: string;
  onOpen: () => void;
  className?: string;
  style?: CSSProperties;
  "data-start-minute"?: number;
  "data-minutes"?: number;
  "data-lane"?: string;
}) {
  const details = useId();
  return (
    <div data-job={id} {...data} style={style} className={cn("box-border flex", className)}>
      <Tooltip words={title} more={`${more} · ${step.words}`}>
        <button
          type="button"
          onClick={onOpen}
          aria-label={title}
          aria-describedby={details}
          className={cn(
            "m-0 box-border flex min-w-0 flex-1 cursor-pointer overflow-hidden rounded-control border-0 text-start font-sans outline-none hover:opacity-90 focus-visible:ring-4 focus-visible:ring-focus-ring",
            isOneLine
              ? "items-center gap-1.5 px-[7px] py-1"
              : "flex-col items-start px-2.5 py-[5px]",
            stepLook(step),
          )}
        >
          <span
            className={cn("block truncate text-label leading-4", isOneLine ? "flex-1" : "w-full")}
          >
            {title}
          </span>{" "}
          <span id={details} className={cn("block", isOneLine ? "shrink-0" : "w-full")}>
            <span className={LINE}>{line}</span> <span className="sr-only">{step.words}</span>
          </span>
        </button>
      </Tooltip>
    </div>
  );
}
