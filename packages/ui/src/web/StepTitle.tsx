// Web StepTitle (design/v4/servlex-look): the heading over the rows of one step, in the step's color.
import type { StepColor } from "@jovi/shared";
import { cn } from "./cn";
import { Icon } from "./Icon";
import { STEP_WORDS } from "./step-classes";

export type StepTitleProps = {
  children: string;
  /** Left out: black, for what is at no step ("Tomorrow"). */
  color?: StepColor;
  /** Beside it, gray: "3 jobs". */
  end?: string;
  id?: string;
  /** The rows can be put away: the title is the button for it. */
  fold?: { isOpen: boolean; onToggle: () => void } | undefined;
};

export function StepTitle({ children, color, end, id, fold }: StepTitleProps) {
  const words = color ? STEP_WORDS[color] : "text-text-primary";
  if (fold) {
    return (
      <div className="relative flex items-center gap-1 font-sans">
        <h2 id={id} className="m-0 text-label">
          <button
            type="button"
            aria-expanded={fold.isOpen}
            onClick={fold.onToggle}
            // The press area is the whole line.
            className={cn(
              "m-0 cursor-pointer rounded-control border-0 bg-transparent p-0 font-sans text-label outline-none after:absolute after:-inset-y-1 after:inset-x-0 after:rounded-control after:content-[''] hover:after:bg-bg-hover/40 focus-visible:after:ring-4 focus-visible:after:ring-focus-ring",
              words,
            )}
          >
            {children}
          </button>
        </h2>
        {end ? <span className="ms-1 text-body-small text-text-secondary">{end}</span> : null}
        <span
          aria-hidden="true"
          className={cn(
            "flex text-fg-icon transition-transform motion-reduce:transition-none",
            fold.isOpen && "rotate-90 rtl:-rotate-90",
          )}
        >
          <Icon name="chevron-forward" size={16} />
        </span>
      </div>
    );
  }
  return (
    <div className="flex items-baseline gap-2 font-sans">
      <h2 id={id} className={cn("m-0 text-label", words)}>
        {children}
      </h2>
      {end ? <span className="text-body-small text-text-secondary">{end}</span> : null}
    </div>
  );
}
