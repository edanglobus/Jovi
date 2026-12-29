// Web FindField (design/v4/servlex-look/2-web-uses-its-width.webp): a field that lists what fits while it is typed
// in, with the typed part in blue. Arrow keys move, Enter picks, Escape closes the list and nothing else.
import { type KeyboardEvent, useId, useState } from "react";
import type { IconName } from "../icons/names";
import { cn } from "./cn";
import { FieldLine } from "./FieldLine";
import { Icon } from "./Icon";
import { Input, type InputProps } from "./Input";
import { FLOAT_SHADOW } from "./layer";

export type FindItem = {
  id: string;
  title: string;
  line?: string | undefined;
  /** For a row that does something, as "Someone new". */
  icon?: IconName;
};

export type FindFieldProps = Pick<
  InputProps,
  "label" | "name" | "placeholder" | "error" | "errorPath" | "autoFocus"
> & {
  value: string;
  onValueChange: (value: string) => void;
  /** Names the list. */
  listLabel: string;
  items: readonly FindItem[];
  onPick: (id: string) => void;
  /** Under the items: "2 more. Keep typing to find them." */
  note?: string | undefined;
};

/** The typed text where a word starts with it, else where it is: "Holly Green" for "gr". */
function placeOf(title: string, typed: string): number {
  const text = title.toLowerCase();
  const wanted = typed.trim().toLowerCase();
  if (wanted === "" || text.length !== title.length) return -1;
  if (text.startsWith(wanted)) return 0;
  const word = text.indexOf(` ${wanted}`);
  return word === -1 ? text.indexOf(wanted) : word + 1;
}

function Found({ title, typed }: { title: string; typed: string }) {
  const start = placeOf(title, typed);
  if (start === -1) return title;
  const end = start + typed.trim().length;
  return (
    <>
      {title.slice(0, start)}
      <span className="text-text-link">{title.slice(start, end)}</span>
      {title.slice(end)}
    </>
  );
}

const MOVES: Record<string, number> = { ArrowDown: 1, ArrowUp: -1 };

export function FindField({
  value,
  onValueChange,
  listLabel,
  items,
  onPick,
  note,
  error,
  errorPath,
  ...input
}: FindFieldProps) {
  const id = useId();
  const [isOpen, setOpen] = useState(false);
  /** null: none yet, so Enter picks nothing by itself. */
  const [at, setAt] = useState<number | null>(null);
  const isShown = isOpen && items.length > 0;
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
        type="text"
        size="lg"
        icon="search"
        autoComplete="off"
        role="combobox"
        aria-expanded={isShown}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={active ? `${id}-${active.id}` : undefined}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        value={value}
        onChange={(event) => {
          setOpen(true);
          setAt(null);
          onValueChange(event.target.value);
        }}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onBlur={() => setOpen(false)}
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
              <span className="min-w-0 wrap-anywhere">
                <span className="block text-label text-text-primary">
                  {item.icon ? item.title : <Found title={item.title} typed={value} />}
                </span>{" "}
                {item.line ? (
                  <span className="block text-body-small text-text-secondary">{item.line}</span>
                ) : null}
              </span>
            </div>
          ))}
        </div>
        {note ? <p className="m-0 px-4 py-2 text-body-small text-text-tertiary">{note}</p> : null}
      </div>
      <FieldLine id={`${id}-error`} hint={undefined} error={error} errorPath={errorPath} />
    </div>
  );
}
