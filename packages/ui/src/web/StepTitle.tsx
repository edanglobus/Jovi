// Web StepTitle (design/v4/servlex-look): the heading over the rows of one step, in the step's color.
import type { StepColor } from "@jovi/shared";
import { cn } from "./cn";
import { STEP_WORDS } from "./step-classes";

export type StepTitleProps = {
  children: string;
  /** Left out: black, for what is at no step ("Tomorrow"). */
  color?: StepColor;
  /** Beside it, gray: "3 jobs". */
  end?: string;
  id?: string;
};

export function StepTitle({ children, color, end, id }: StepTitleProps) {
  return (
    <div className="flex items-baseline gap-2 font-sans">
      <h2 id={id} className={cn("m-0 text-label", color ? STEP_WORDS[color] : "text-text-primary")}>
        {children}
      </h2>
      {end ? <span className="text-body-small text-text-secondary">{end}</span> : null}
    </div>
  );
}
