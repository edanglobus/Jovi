// Web AnswerTiles (design/v4/servlex-look, picture 36): a few short answers, three in a row, the phone's twin.
// With `picked` they are a choice of one that waits for its own button; without it a press is the answer.
import { Radio } from "@base-ui/react/radio";
import { RadioGroup } from "@base-ui/react/radio-group";
import { Button } from "./Button";
import { cn } from "./cn";

export type Answer<T extends string> = { id: T; label: string };

export type AnswerTilesProps<T extends string> = {
  /** What is asked, for a screen reader. */
  label: string;
  answers: readonly Answer<T>[];
  onAnswer: (id: T) => void;
  /** The one that is picked, or null for none yet. */
  picked?: T | null | undefined;
  disabled?: boolean | undefined;
  /** In a form: the label shows over them, as over a field. */
  field?: boolean;
  /** The one on its way, and what it says while it goes. */
  working?: { id: T; label: string } | null | undefined;
};

const GRID = "m-0 grid grid-cols-3 gap-2";

const TILE = cn(
  "m-0 box-border flex min-h-11 cursor-pointer select-none items-center justify-center rounded-[12px] border-0 bg-bg-selected px-2 py-2 text-center font-sans text-body font-[600] text-text-primary outline-none",
  "hover:bg-border-default look:in-data-dialog:bg-bg-surface look:in-data-dialog:hover:bg-bg-selected focus-visible:ring-4 focus-visible:ring-focus-ring",
  "data-checked:bg-action-primary! data-checked:text-text-on-action",
);

export function AnswerTiles<T extends string>({
  label,
  answers,
  onAnswer,
  picked,
  disabled = false,
  field = false,
  working,
}: AnswerTilesProps<T>) {
  if (picked === undefined) {
    return (
      // biome-ignore lint/a11y/useSemanticElements: a fieldset brings its own border and legend
      <div role="group" aria-label={label} className={GRID}>
        {answers.map(({ id, label: words }) => (
          <Button
            key={id}
            variant="secondary"
            className="min-h-11 rounded-[12px]"
            // Still the first thing the focus lands on, so it is not `disabled`.
            aria-disabled={disabled || undefined}
            loading={working?.id === id}
            {...(working && { loadingLabel: working.label })}
            onClick={() => disabled || onAnswer(id)}
          >
            {words}
          </Button>
        ))}
      </div>
    );
  }
  const group = (
    <RadioGroup
      aria-label={label}
      value={picked}
      disabled={disabled}
      onValueChange={(id) => onAnswer(id as T)}
      className={GRID}
    >
      {answers.map(({ id, label: words }) => (
        <Radio.Root
          key={id}
          value={id}
          className={cn(TILE, "data-disabled:cursor-not-allowed data-disabled:opacity-60")}
        >
          <span className="min-w-0 wrap-anywhere">{words}</span>
        </Radio.Root>
      ))}
    </RadioGroup>
  );
  if (!field) return group;
  return (
    <div className="flex flex-col gap-1.5 font-sans">
      {/* The group has its name already. */}
      <span aria-hidden="true" className="text-label text-text-primary">
        {label}
      </span>
      {group}
    </div>
  );
}
