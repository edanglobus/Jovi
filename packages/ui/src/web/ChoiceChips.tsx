// Web ChoiceChips (design/v4/side-panel/web-new-job): one pick from a few words, the phone's name and
// props. Pressing the picked one clears it. Base UI's radio group brings the arrow keys.
import { Radio } from "@base-ui/react/radio";
import { RadioGroup } from "@base-ui/react/radio-group";
import { useEffect, useId, useRef } from "react";
import { cn } from "./cn";
import { useIsCentered } from "./drawer-look";
import { FieldLine } from "./FieldLine";

export type Choice<T extends string> = { value: T; label: string };

export type ChoiceChipsProps<T extends string> = {
  label: string;
  choices: readonly Choice<T>[];
  picked: T | null;
  /** `null`: the picked one was pressed again. */
  onPick: (value: T | null) => void;
  error?: string | undefined;
  /** The request field the error is about (`data-error` on its line). */
  errorPath?: string;
  disabled?: boolean;
  /** Beside the label: "Takes about 30 min". */
  aside?: string | undefined;
  /** A title of the form's part ("When?"), not the small name of a field. */
  isTitle?: boolean;
  /** Keeps the label for screen readers only. */
  hideLabel?: boolean;
  /** In one line, which goes sideways when it is long. */
  isOneLine?: boolean;
  /** A last chip that brings the rest of the choices ("More"). */
  more?: { label: string; onMore: () => void } | undefined;
};

const CHIP =
  "m-0 box-border inline-flex min-h-9 max-w-full cursor-pointer select-none items-center rounded-full border border-solid border-border-strong bg-bg-surface px-3.5 py-1.5 font-sans text-label font-[500] text-text-secondary outline-none hover:bg-bg-selected focus-visible:ring-4 focus-visible:ring-focus-ring";

/** In the new look: white on gray, and the picked one is solid blue. */
const PLAIN =
  "border-transparent text-text-primary data-checked:border-transparent data-checked:bg-action-primary data-checked:hover:bg-action-primary data-checked:text-text-on-action";

export function ChoiceChips<T extends string>({
  label,
  choices,
  picked,
  onPick,
  error,
  errorPath,
  disabled = false,
  aside,
  isTitle = false,
  hideLabel = false,
  isOneLine = false,
  more,
}: ChoiceChipsProps<T>) {
  const isPlain = useIsCentered();
  const id = useId();
  const lineId = error ? `${id}-error` : undefined;
  const row = useRef<HTMLDivElement>(null);
  /** How many chips stood before More, once it was pressed. */
  const before = useRef<number | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when the choices grow
  useEffect(() => {
    if (before.current === null) return;
    // More went away with the press: its focus goes to the first chip it brought.
    row.current?.querySelectorAll<HTMLElement>('[role="radio"]')[before.current]?.focus();
    before.current = null;
  }, [choices.length]);
  return (
    <div className="flex flex-col gap-1.5 font-sans">
      <span
        id={id}
        className={cn(
          isTitle ? "px-1 text-body font-[600]" : "text-label",
          "text-text-primary",
          hideLabel && "sr-only",
        )}
      >
        {label}
        {aside ? <span className="ms-2 font-[400] text-text-secondary">{aside}</span> : null}
      </span>
      <RadioGroup
        ref={row}
        aria-labelledby={id}
        aria-describedby={lineId}
        value={picked}
        disabled={disabled}
        onValueChange={(value) => onPick(value as T)}
        className={cn(
          "flex gap-2",
          isOneLine ? "-m-1 overflow-x-auto p-1 [scrollbar-width:none] *:shrink-0" : "flex-wrap",
        )}
      >
        {choices.map((choice) => (
          <Radio.Root
            key={choice.value}
            value={choice.value}
            onClick={() => {
              if (choice.value === picked && !disabled) onPick(null);
            }}
            className={cn(
              CHIP,
              "data-checked:border-border-brand data-checked:bg-status-info-bg data-checked:text-text-link data-disabled:cursor-default data-disabled:opacity-50",
              isPlain && PLAIN,
            )}
          >
            <span className="min-w-0 wrap-anywhere">{choice.label}</span>
          </Radio.Root>
        ))}
        {more ? (
          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              before.current = choices.length;
              more.onMore();
            }}
            className={cn(CHIP, isPlain && PLAIN)}
          >
            {more.label}
          </button>
        ) : null}
      </RadioGroup>
      <FieldLine id={lineId} hint={undefined} error={error} errorPath={errorPath} />
    </div>
  );
}
