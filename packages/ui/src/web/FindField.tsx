// Web FindField (design/v4/servlex-look/2-web-uses-its-width.webp): a field that lists what fits while it is typed
// in, with the typed part in blue. Arrow keys move, Enter picks, Escape closes the list and nothing else.
import { type KeyboardEvent, useId, useState } from "react";
import { cn } from "./cn";
import { useFieldLook } from "./FieldCard";
import { FieldLine } from "./FieldLine";
import { type FindItem, FoundWords } from "./FoundWords";
import { Icon } from "./Icon";
import { Input, type InputProps } from "./Input";
import { FLOAT_SHADOW } from "./layer";
import { shapePhone } from "./PhoneInput";

export type { FindItem };

export type FindFieldProps = Pick<
  InputProps,
  "label" | "name" | "placeholder" | "hint" | "error" | "errorPath" | "autoFocus"
> & {
  value: string;
  onValueChange: (value: string) => void;
  /** Names the list. */
  listLabel: string;
  items: readonly FindItem[];
  onPick: (id: string) => void;
  /** Under the items: "2 more. Keep typing to find them." */
  note?: string | undefined;
  /** One field of a form, not the one search over it: as tall as its neighbors, with no icon. */
  isPlain?: boolean;
  /** Writes a US number as 718-555-0142 while it is typed. */
  isPhone?: boolean;
  /** Comes with true when the field has the focus, and false when it is left. */
  onFocusChange?: (hasFocus: boolean) => void;
};

const MOVES: Record<string, number> = { ArrowDown: 1, ArrowUp: -1 };

export function FindField({
  value,
  onValueChange,
  listLabel,
  items,
  onPick,
  note,
  isPlain = false,
  isPhone = false,
  onFocusChange,
  hint,
  error,
  errorPath,
  ...input
}: FindFieldProps) {
  const id = useId();
  const look = useFieldLook();
  const [isOpen, setOpen] = useState(false);
  /** null: no arrow key yet. */
  const [moved, setAt] = useState<number | null>(null);
  const isShown = isOpen && items.length > 0;
  // Once something is typed Enter takes the first one, and it shows that.
  const at = moved ?? (value.trim() === "" ? null : 0);
  const active = isShown && at !== null ? items[at] : undefined;
  const pick = (one: FindItem) => {
    setOpen(false);
    setAt(null);
    onPick(one.id);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const step = MOVES[event.key];
    if (step !== undefined && items.length > 0) {
      event.preventDefault();
      setOpen(true);
      const from = at ?? (step === 1 ? -1 : items.length);
      setAt((from + step + items.length) % items.length);
    } else if (event.key === "Enter" && active) {
      event.preventDefault();
      pick(active);
    } else if (event.key === "Escape" && isShown) {
      // The list, not the form around it.
      event.stopPropagation();
      event.nativeEvent.stopImmediatePropagation();
      setOpen(false);
      setAt(null);
    }
  };
  return (
    <div className="relative font-sans">
      <Input
        {...input}
        {...(isPhone ? { type: "tel", inputMode: "tel" } : { type: "text" })}
        {...(!isPlain && { size: "lg", icon: "search" })}
        autoComplete="off"
        role="combobox"
        aria-expanded={isShown}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={active ? `${id}-${active.id}` : undefined}
        aria-invalid={error ? true : undefined}
        aria-describedby={error || hint ? `${id}-error` : undefined}
        value={value}
        onChange={(event) => {
          setOpen(true);
          setAt(null);
          onValueChange(isPhone ? shapePhone(event.currentTarget) : event.target.value);
        }}
        onFocus={() => {
          setOpen(true);
          onFocusChange?.(true);
        }}
        onClick={() => setOpen(true)}
        onBlur={() => {
          setOpen(false);
          onFocusChange?.(false);
        }}
        onKeyDown={onKeyDown}
      />
      <div
        // Always there, so the field's `aria-controls` has something to name.
        hidden={!isShown}
        className={cn(
          "absolute inset-x-0 top-full z-10 mt-1.5 overflow-clip rounded-sheet bg-bg-surface py-1.5 dark:border dark:border-solid dark:border-border-strong",
          FLOAT_SHADOW,
        )}
      >
        <div id={`${id}-list`} role="listbox" aria-label={listLabel}>
          {items.map((item, index) => (
            // biome-ignore lint/a11y/useKeyWithClickEvents: the field has the keys (aria-activedescendant)
            <div
              key={item.id}
              id={`${id}-${item.id}`}
              role="option"
              tabIndex={-1}
              aria-selected={index === at}
              // The field keeps the focus, so the list is still there when the press ends.
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => pick(item)}
              className={cn(
                "flex cursor-pointer items-center gap-3 px-4 py-2.5 hover:bg-bg-hover",
                index === at && "bg-bg-hover",
              )}
            >
              {item.icon ? (
                <span aria-hidden="true" className="flex text-fg-icon">
                  <Icon name={item.icon} size={18} />
                </span>
              ) : null}
              <FoundWords item={item} typed={value} />
            </div>
          ))}
        </div>
        {note ? <p className="m-0 px-4 py-2 text-body-small text-text-tertiary">{note}</p> : null}
      </div>
      <div className={cn(look.under, "empty:hidden")}>
        <FieldLine id={`${id}-error`} hint={hint} error={error} errorPath={errorPath} />
      </div>
    </div>
  );
}
