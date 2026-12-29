// A job of the calendar in the Servlex look (design/v4/servlex-look/14-web.webp): one solid block in its step's
// color, the whole of it one button. The word is always there: the color alone says nothing to some people.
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
  onOpen,
  className,
  style,
  ...data
}: {
  id: string;
  title: string;
  /** "11:30 AM, Rekey, 14 Park Row" */
  line: string;
  step: CalendarStep;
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
      <Tooltip words={title} more={`${line} · ${step.words}`}>
        <button
          type="button"
          onClick={onOpen}
          aria-label={title}
          aria-describedby={details}
          className={cn(
            "m-0 box-border flex min-w-0 flex-1 cursor-pointer flex-col items-start overflow-hidden rounded-control border-0 px-2.5 py-[5px] text-start font-sans outline-none hover:opacity-90 focus-visible:ring-4 focus-visible:ring-focus-ring",
            stepLook(step),
          )}
        >
          <span className="block w-full truncate text-label leading-4">{title}</span>{" "}
          <span id={details} className="block w-full">
            <span className={LINE}>{line}</span> <span className={LINE}>{step.words}</span>
          </span>
        </button>
      </Tooltip>
    </div>
  );
}
