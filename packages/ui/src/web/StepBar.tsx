// Web StepBar (design/v4/servlex-look, Today): the day's jobs by step, as wide as they are many. A press
// shows only that step, a second press shows all again. A step with no job is light and has no press. It ends at the logo's dot.
import type { StepColor } from "@jovi/shared";
import { cn } from "./cn";
import { STEP_FILL, STEP_TINT, STEP_WORDS } from "./step-classes";

export type StepBarPart = {
  id: string;
  /** "Needs a tech". */
  label: string;
  count: number;
  /** Read aloud: "Needs a tech, 2 jobs". */
  spoken: string;
  color: StepColor;
  /** Only its jobs show now. */
  on?: boolean;
};

export type StepBarProps = {
  /** What a press does: "Show only one step". */
  label: string;
  parts: readonly StepBarPart[];
  /** All jobs are done: the dot fills. */
  isDone?: boolean;
  onPress: (id: string) => void;
};

const PART =
  "m-0 box-border flex min-h-8 items-center rounded-full border-0 px-3.5 text-start font-sans text-label leading-[18px] whitespace-nowrap tabular-nums";

function Part({
  part: { id, label, count, spoken, color, on = false },
  isQuiet,
  onPress,
}: {
  part: StepBarPart;
  /** Another one shows alone: still a button, so its words stay easy to read. */
  isQuiet: boolean;
  onPress: (id: string) => void;
}) {
  if (count === 0) {
    return (
      <span className={cn(PART, "flex-1", STEP_TINT[color])}>
        {label} {count}
      </span>
    );
  }
  return (
    <button
      type="button"
      aria-label={spoken}
      aria-pressed={on}
      onClick={() => onPress(id)}
      // The share of the day, with room for the words of a step with one job.
      style={{ flexGrow: count + 1 }}
      className={cn(
        PART,
        "cursor-pointer outline-none transition-opacity duration-150 motion-reduce:transition-none hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-text-link focus-visible:outline-solid",
        isQuiet
          ? ["bg-bg-surface ring-1 ring-border-default ring-inset", STEP_WORDS[color]]
          : ["text-step-on", STEP_FILL[color]],
      )}
    >
      {label} {count}
    </button>
  );
}

export function StepBar({ label, parts, isDone = false, onPress }: StepBarProps) {
  const hasOne = parts.some((part) => part.on);
  const last = parts.at(-1);
  const draw = (part: StepBarPart) => (
    <Part key={part.id} part={part} isQuiet={hasOne && !part.on} onPress={onPress} />
  );
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset is for form fields
    <div role="group" aria-label={label} className="flex flex-wrap items-center gap-1.5 font-sans">
      {parts.slice(0, -1).map(draw)}
      {/* The dot stays with the last step, so it is never alone on a line of its own. */}
      <span
        className="flex min-w-0 items-center gap-1.5"
        style={{ flexGrow: (last?.count ?? 0) + 1 }}
      >
        {last ? draw(last) : null}
        <span
          aria-hidden="true"
          className={cn(
            "size-3.5 shrink-0 rounded-full",
            isDone ? "bg-step-done" : "bg-bg-selected",
          )}
        />
      </span>
    </div>
  );
}
