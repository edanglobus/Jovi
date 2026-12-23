// Web ChoiceTiles (design v4 onboarding, web-setup-1-trade and -4-techs-and-share): one pick from tiles
// with an icon or a second line, two in a row, one on a phone. A radio group: the arrow keys move the pick.
import { Radio } from "@base-ui/react/radio";
import { RadioGroup } from "@base-ui/react/radio-group";
import { type ReactNode, useId } from "react";
import type { Choice } from "./ChoiceChips";
import { cn } from "./cn";
import { FieldLine } from "./FieldLine";

export type ChoiceTile<T extends string> = Choice<T> & {
  /** Decoration: it takes the tile's color. */
  icon?: ReactNode;
  /** What the pick means, under its label. */
  line?: string;
};

export type ChoiceTilesProps<T extends string> = {
  /** For screen readers: the page's title says it to the eye. */
  label: string;
  choices: readonly ChoiceTile<T>[];
  picked: T | null;
  onPick: (value: T) => void;
  error?: string | undefined;
};

export function ChoiceTiles<T extends string>({
  label,
  choices,
  picked,
  onPick,
  error,
}: ChoiceTilesProps<T>) {
  const lineId = useId();
  return (
    <div className="@container flex flex-col gap-3 font-sans">
      <RadioGroup
        aria-label={label}
        aria-describedby={error ? lineId : undefined}
        value={picked}
        onValueChange={(value) => onPick(value as T)}
        className="grid grid-cols-1 gap-2.5 @min-[420px]:grid-cols-2"
      >
        {choices.map((choice) => (
          <Radio.Root
            key={choice.value}
            value={choice.value}
            className={cn(
              "group m-0 box-border flex min-h-15 cursor-pointer select-none items-center gap-3 rounded-[16px] border border-solid border-border-strong bg-bg-surface px-4 py-3 font-sans text-body font-[500] text-text-primary outline-none",
              "hover:bg-bg-selected focus-visible:ring-4 focus-visible:ring-focus-ring",
              "data-checked:border-fg-brand data-checked:bg-bg-brand-subtle",
            )}
          >
            {choice.icon ? (
              <span
                aria-hidden="true"
                className="flex shrink-0 text-text-secondary group-data-checked:text-fg-brand"
              >
                {choice.icon}
              </span>
            ) : null}
            {choice.line ? (
              <span className="flex min-w-0 flex-col wrap-anywhere">
                <span className="font-[600]">{choice.label}</span>{" "}
                <span className="text-body-small font-[400] text-text-tertiary">{choice.line}</span>
              </span>
            ) : (
              <span className="min-w-0 wrap-anywhere">{choice.label}</span>
            )}
          </Radio.Root>
        ))}
      </RadioGroup>
      <FieldLine id={lineId} hint={undefined} error={error} />
    </div>
  );
}
