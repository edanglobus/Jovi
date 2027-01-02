// Web DayTiles and DayNumbers (design/v4/servlex-look/19-compare-phone-and-browser.webp): Today in a phone's window. How many
// jobs stand at each step, a press shows only those; and the day's money in one low card. As the phone app's.
import type { StepColor } from "@jovi/shared";
import type { IconName } from "../icons/names";
import { cn } from "./cn";
import { Icon } from "./Icon";
import { STEP_FILL } from "./step-classes";

export type DayTilesProps<Id extends string> = {
  /** What the tiles do, for screen readers: "Show only". */
  label: string;
  tiles: readonly {
    id: Id;
    label: string;
    count: number;
    /** Read aloud: "Needs a tech, 2 jobs". */
    spoken: string;
    icon: IconName;
    color: StepColor;
    /** Only its jobs show now. */
    on?: boolean;
  }[];
  onPress: (id: Id) => void;
};

const RING: Record<StepColor, string> = {
  needsTech: "border-step-needs-tech",
  waiting: "border-step-waiting",
  accepted: "border-step-accepted",
  onTheWay: "border-step-on-the-way",
  arrived: "border-step-arrived",
  done: "border-step-done",
  late: "border-step-late",
};

export function DayTiles<Id extends string>({ label, tiles, onPress }: DayTilesProps<Id>) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset is for form fields
    <div role="group" aria-label={label} className="flex flex-wrap gap-2 font-sans">
      {tiles.map(({ id, count, spoken, icon, color, on = false, ...tile }) => (
        <button
          key={id}
          type="button"
          aria-label={spoken}
          aria-pressed={on}
          onClick={() => onPress(id)}
          className={cn(
            "m-0 box-border flex min-h-14 min-w-16 flex-1 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-sheet border-2 border-solid bg-bg-card px-0.5 py-1.5 font-sans outline-none focus-visible:ring-4 focus-visible:ring-focus-ring",
            on ? RING[color] : "border-transparent",
          )}
        >
          <span className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className={cn(
                "flex size-5.5 items-center justify-center rounded-full text-step-on",
                STEP_FILL[color],
              )}
            >
              <Icon name={icon} size={13} />
            </span>
            <span className="text-title leading-[22px] text-text-primary tabular-nums">
              {count}
            </span>
          </span>
          <span className="text-center text-caption tracking-[-0.02em] text-text-secondary">
            {tile.label}
          </span>
        </button>
      ))}
    </div>
  );
}

export type DayNumbersProps = {
  /** `isTheirs`: green, money that is theirs. */
  items: readonly {
    label: string;
    value: string;
    /** Smaller, one under the other: "$150 + tax". */
    notes?: readonly string[];
    isTheirs?: boolean;
  }[];
};

export function DayNumbers({ items }: DayNumbersProps) {
  return (
    <dl className="m-0 flex rounded-sheet bg-bg-card py-2.5 font-sans">
      {items.map(({ label, value, notes = [], isTheirs = false }, index) => (
        <div
          key={label}
          className={cn(
            "min-w-0 flex-1 px-3",
            index > 0 && "border-0 border-s border-solid border-border-default",
          )}
        >
          <dt className="m-0 text-body-small text-text-tertiary">{label}</dt>
          <dd
            className={cn(
              "m-0 text-body font-[600] tabular-nums [overflow-wrap:anywhere]",
              isTheirs ? "text-step-done-text" : "text-text-primary",
            )}
          >
            {value}
          </dd>
          {notes.map((note) => (
            <dd key={note} className="m-0 text-caption text-text-tertiary">
              {note}
            </dd>
          ))}
        </div>
      ))}
    </dl>
  );
}
