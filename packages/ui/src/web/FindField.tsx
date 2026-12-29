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

type Part = { start: number; end: number };

/** Digits typed with or without their dashes: "2025550" is in "202-555-0142". */
function digitsIn(text: string, typed: string): Part | null {
  if (!/^[\d\s().+-]+$/.test(typed)) return null;
  const wanted = typed.replace(/\D/g, "");
  const places = [...text.matchAll(/\d/g)].map(({ index }) => index);
  const at = places
    .map((place) => text[place])
    .join("")
    .indexOf(wanted);
  const start = places[at];
  const last = places[at + wanted.length - 1];
  return wanted === "" || start === undefined || last === undefined
    ? null
    : { start, end: last + 1 };
}

/** The typed text where a word starts with it, else where it is: "Holly Green" for "gr". */
function partOf(text: string, typed: string): Part | null {
  const low = text.toLowerCase();
  const wanted = typed.trim().toLowerCase();
  if (wanted === "" || low.length !== text.length) return null;
  const word = ` ${low}`.indexOf(` ${wanted}`);
  const start = word === -1 ? low.indexOf(wanted) : word;
  return start === -1 ? digitsIn(text, wanted) : { start, end: start + wanted.length };
}

function Marked({ text, part }: { text: string; part: Part | null }) {
  if (!part) return text;
  return (
    <>
      {text.slice(0, part.start)}
      <span className="text-text-link">{text.slice(part.start, part.end)}</span>
      {text.slice(part.end)}
    </>
  );
}

/** What was found: the typed part is blue in the name, else in the number or the street under it. */
function Words({ item, typed }: { item: FindItem; typed: string }) {
  const { title, line, icon } = item;
  const inTitle = icon ? null : partOf(title, typed);
  const inLine = icon || inTitle || !line ? null : partOf(line, typed);
  return (
    <span className="min-w-0 wrap-anywhere">
      <span className="block text-label text-text-primary">
        <Marked text={title} part={inTitle} />
      </span>{" "}
      {line ? (
        <span className="block text-body-small text-text-secondary">
          <Marked text={line} part={inLine} />
        </span>
      ) : null}
    </span>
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
              <Words item={item} typed={value} />
            </div>
          ))}
        </div>
        {note ? <p className="m-0 px-4 py-2 text-body-small text-text-tertiary">{note}</p> : null}
      </div>
      <FieldLine id={`${id}-error`} hint={undefined} error={error} errorPath={errorPath} />
    </div>
  );
}
