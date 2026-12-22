// Web FilterChips (design/v4/jobs-table.png, Figma 321:2513): what the list is filtered by, one
// chip each with its x.
import { Button } from "./Button";
import { cn } from "./cn";
import { Icon } from "./Icon";
import { LINE_SHADOW } from "./layer";

export type FilterChip = {
  id: string;
  label: string;
  /** Names the x ("Remove Dani"). */
  removeLabel: string;
  onRemove: () => void;
};

export type FilterChipsProps = {
  /** Before the chips, as "Showing 8 of 128 jobs". Leave it out while the count is not known. */
  note?: string | undefined;
  chips: readonly FilterChip[];
  /** Drops every filter. Leave it out when there is nothing to clear. */
  clear?: { label: string; onClear: () => void } | undefined;
};

export function FilterChips({ note, chips, clear }: FilterChipsProps) {
  // Nothing filtered, nothing to say: no empty row above the list.
  if (!note && chips.length === 0 && !clear) return null;
  return (
    // min-h-9: the row keeps its height when "Clear all" comes and goes.
    <div className="m-0 box-border flex min-h-9 flex-wrap items-center gap-x-2.5 gap-y-2 font-sans">
      {note ? (
        <span className="text-body-small text-text-secondary tabular-nums">{note}</span>
      ) : null}
      {chips.map(({ id, label, removeLabel, onRemove }) => (
        <span
          key={id}
          className={cn(
            "box-border inline-flex h-8 max-w-full items-center gap-0.5 rounded-full border border-border-strong bg-bg-surface ps-3 pe-1",
            LINE_SHADOW,
          )}
        >
          <span className="truncate text-label text-text-primary">{label}</span>
          <button
            type="button"
            aria-label={removeLabel}
            onClick={onRemove}
            className="m-0 box-border inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0 text-fg-icon outline-none hover:bg-bg-selected focus-visible:ring-4 focus-visible:ring-focus-ring"
          >
            <Icon name="x" size={14} />
          </button>
        </span>
      ))}
      {clear ? (
        <Button variant="tertiary" size="sm" className="px-2" onClick={clear.onClear}>
          {clear.label}
        </Button>
      ) : null}
    </div>
  );
}
