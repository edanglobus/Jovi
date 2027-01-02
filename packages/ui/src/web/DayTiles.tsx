// Web DayTiles and DayNumbers (design/v4/servlex-look/19-compare-phone-and-browser.webp): Today in a phone's window. How many
// jobs stand at each step, a press shows only those; and the day's money in one low card. As the phone app's.
import { type OtherAmount, type StepColor, turnedAmount } from "@jovi/shared";
import { useState } from "react";
import type { IconName } from "../icons/names";
import { cn } from "./cn";
import { Icon } from "./Icon";
import { STEP_FILL } from "./step-classes";
import { TurnButton } from "./TurnButton";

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
  /** `isTheirs`: green, money that is theirs. `other`: a press turns it into that, and back. */
  items: readonly { label: string; value: string; isTheirs?: boolean; other?: OtherAmount }[];
};

function DayNumber({
  item,
  isFirst,
}: {
  item: DayNumbersProps["items"][number];
  isFirst: boolean;
}) {
  const [isOther, setOther] = useState(false);
  const { label, value, spoken } = turnedAmount(item, isOther);
  return (
    <div
      className={cn(
        "relative min-w-0 flex-1 px-3.5",
        !isFirst && "border-0 border-s border-solid border-border-default",
      )}
    >
      <dt className="m-0 truncate text-body-small text-text-tertiary">{label}</dt>
      <dd
        className={cn(
          "m-0 text-body font-[600] tabular-nums [overflow-wrap:anywhere]",
          item.isTheirs ? "text-step-done-text" : "text-text-primary",
        )}
      >
        {spoken ? (
          <TurnButton spoken={spoken} onPress={() => setOther(!isOther)}>
            {value}
          </TurnButton>
        ) : (
          value
        )}
      </dd>
    </div>
  );
}

export function DayNumbers({ items }: DayNumbersProps) {
  return (
    <dl className="m-0 flex rounded-sheet bg-bg-card py-2.5 font-sans">
      {items.map((item, index) => (
        <DayNumber key={item.label} item={item} isFirst={index === 0} />
      ))}
    </dl>
  );
}
