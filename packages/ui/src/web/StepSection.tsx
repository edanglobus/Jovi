// Web StepSection: inside a GroupCard, the rows that stand at one step ("On the way"), under its name, how
// many there are and what the step means. Steps come in the order the work goes through them.
import { type ReactNode, useId, useState } from "react";
import { type BadgeTone, StatusMark } from "./Badge";
import { cn } from "./cn";
import { Icon } from "./Icon";

export type StepSectionProps = {
  title: string;
  /** What it means to stand here, in one short line. */
  line: string;
  count: number;
  /** The status dot, the same as in every other list. */
  tone: BadgeTone;
  hollow?: true | undefined;
  /** Closed until it is pressed: what is done. */
  folds?: boolean;
  /** ListRows. */
  children: ReactNode;
};

const BAND =
  "m-0 box-border flex w-full items-baseline gap-x-2 border-0 bg-bg-page px-4 py-2.5 text-start font-sans @min-[400px]:px-6";

export function StepSection({
  title,
  line,
  count,
  tone,
  hollow,
  folds = false,
  children,
}: StepSectionProps) {
  const [isPressed, setIsPressed] = useState(false);
  const open = !folds || isPressed;
  const id = useId();
  const words = (
    <>
      <span className="self-center">
        <StatusMark tone={tone} hollow={hollow} />
      </span>
      <span className="shrink-0 text-body-small font-[600] text-text-primary">{title}</span>
      <span className="shrink-0 text-body-small text-text-tertiary tabular-nums">{count}</span>
      <span className="ms-auto min-w-0 text-end text-caption text-text-tertiary">{line}</span>
    </>
  );
  return (
    <li className="m-0 border-0 border-t border-solid border-border-default">
      {folds ? (
        <h3 className="m-0">
          <button
            type="button"
            aria-expanded={open}
            aria-controls={open ? id : undefined}
            onClick={() => setIsPressed(!open)}
            className={cn(
              BAND,
              "cursor-pointer outline-none hover:bg-bg-hover focus-visible:ring-4 focus-visible:ring-focus-ring focus-visible:ring-inset",
            )}
          >
            {words}
            <span
              className={cn(
                "flex shrink-0 self-center text-fg-icon transition-transform duration-150 motion-reduce:transition-none",
                open && "rotate-90 rtl:-rotate-90",
              )}
            >
              <Icon name="chevron-forward" />
            </span>
          </button>
        </h3>
      ) : (
        <h3 className={BAND}>{words}</h3>
      )}
      {open ? (
        <ul id={id} className="m-0 list-none p-0">
          {children}
        </ul>
      ) : null}
    </li>
  );
}
