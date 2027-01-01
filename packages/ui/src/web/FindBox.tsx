// Web FindBox (design/v4/servlex-look/2-web-uses-its-width.webp): one field over the page that finds anything, its
// answers in groups under it. Arrow keys move over every group, Enter opens, Escape closes.
import { Dialog as Base } from "@base-ui/react/dialog";
import { type KeyboardEvent, type ReactNode, useEffect, useId, useRef, useState } from "react";
import { cn } from "./cn";
import { type FindItem, FoundWords } from "./FoundWords";
import { Icon } from "./Icon";
import { Input } from "./Input";
import { FLOAT_SHADOW, SCRIM } from "./layer";

export type FindBoxItem = FindItem & {
  /** At the end: "1:00 PM". */
  end?: string;
  /** Under `end`: `StepWord`. */
  endLine?: ReactNode;
  /** It adds something: a blue plus at its end. */
  hasPlus?: boolean;
  /** It opens a page, which takes no focus: it goes back to where it was. Else what opens takes it. */
  returnsFocus?: boolean;
};

export type FindBoxGroup = {
  id: string;
  label: string;
  items: readonly FindBoxItem[];
  /** Read aloud only: its one row says it. */
  isLabelHidden?: boolean;
  /** Short words side by side, not rows. */
  isPills?: boolean;
  /** "2 more. Keep typing to find them." */
  note?: string | undefined;
};

export type FindBoxProps = {
  label: string;
  placeholder: string;
  value: string;
  onValueChange: (value: string) => void;
  /** Each item's `id` is its own in the whole box. */
  groups: readonly FindBoxGroup[];
  onPick: (id: string) => void;
  onClose: () => void;
  /** More is on its way: Enter waits, so it never opens what only stood first for a moment. */
  isBusy?: boolean;
  /** Said over the groups: nothing fits, and what else to try. */
  top?: { title: string; line: string } | undefined;
  /** Said under the groups: a part could not be read. */
  children?: ReactNode;
  keys: readonly { keys: readonly string[]; words: string }[];
};

const ROWS =
  "overflow-hidden rounded-sheet bg-bg-surface *:border-0 *:border-solid *:border-border-default *:not-first:border-t";
const PILLS = "flex flex-wrap gap-2";

const MOVES: Record<string, number> = { ArrowDown: 1, ArrowUp: -1 };

export function FindBox({
  label,
  placeholder,
  value,
  onValueChange,
  groups,
  onPick,
  onClose,
  isBusy = false,
  top,
  children,
  keys,
}: FindBoxProps) {
  const id = useId();
  const popup = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const isPicked = useRef(false);
  const items = groups.flatMap((group) => group.items);
  /** null: the first one, whatever it is by now. */
  const [marked, setMarked] = useState<string | null>(null);
  const at = Math.max(
    0,
    items.findIndex((item) => item.id === marked),
  );
  const active = items[at];
  const hasMoved = active !== undefined && active.id === marked;
  const idOf = (item: FindBoxItem) => `${id}-${item.id}`;
  useEffect(() => {
    if (marked === null) return;
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
  }, [marked]);
  const pick = (item: FindBoxItem) => {
    isPicked.current = !item.returnsFocus;
    onPick(item.id);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const step = MOVES[event.key];
    if (step !== undefined && items.length > 0) {
      event.preventDefault();
      setMarked(items[(at + step + items.length) % items.length]?.id ?? null);
    } else if (event.key === "Enter" && !event.nativeEvent.isComposing) {
      event.preventDefault();
      if (active && (hasMoved || !isBusy)) pick(active);
    }
  };
  return (
    <Base.Root open onOpenChange={(open) => open || onClose()}>
      <Base.Portal>
        <Base.Backdrop className={cn(SCRIM, "z-50")} />
        <Base.Popup
          aria-label={label}
          aria-modal="true"
          ref={popup}
          initialFocus={() => popup.current?.querySelector("input") ?? true}
          finalFocus={() => !isPicked.current}
          className={cn(
            "fixed inset-x-0 top-[72px] z-50 mx-auto my-0 box-border flex max-h-[calc(100dvh-96px)] w-[640px] max-w-[calc(100vw-32px)] flex-col overflow-clip rounded-sheet border-0 border-solid border-border-strong bg-bg-page font-sans text-text-primary outline-none dark:border",
            "transition-[opacity,scale] duration-150 data-starting-style:scale-[0.98] data-starting-style:opacity-0 data-ending-style:opacity-0 motion-reduce:transition-none max-[600px]:top-4 max-[600px]:max-h-[calc(100dvh-32px)]",
            FLOAT_SHADOW,
          )}
        >
          <div className="shrink-0 p-4 pb-2">
            <Input
              label={label}
              hideLabel
              size="lg"
              icon="search"
              role="combobox"
              autoComplete="off"
              spellCheck={false}
              aria-expanded={items.length > 0}
              aria-controls={`${id}-list`}
              aria-autocomplete="list"
              aria-activedescendant={active ? idOf(active) : undefined}
              placeholder={placeholder}
              value={value}
              onChange={(event) => {
                setMarked(null);
                onValueChange(event.target.value);
              }}
              onKeyDown={onKeyDown}
            />
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-3">
            <div role="status" className={top ? "px-1 pt-3" : undefined}>
              {top ? (
                <>
                  <p className="m-0 text-label text-text-primary">{top.title}</p>
                  <p className="m-0 text-body-small text-text-secondary">{top.line}</p>
                </>
              ) : null}
            </div>
            <div ref={list} id={`${id}-list`} role="listbox" aria-label={label}>
              {groups
                .filter((group) => group.items.length > 0)
                .map((group) => (
                  // biome-ignore lint/a11y/useSemanticElements: a fieldset can't stand in a listbox
                  <div key={group.id} role="group" aria-label={group.label}>
                    {group.isLabelHidden ? null : (
                      <p aria-hidden="true" className="m-0 pt-3 pb-2 text-label text-text-primary">
                        {group.label}
                      </p>
                    )}
                    <div
                      className={cn(group.isPills ? PILLS : ROWS, group.isLabelHidden && "mt-2")}
                    >
                      {group.items.map((item) => (
                        <Option
                          key={item.id}
                          id={idOf(item)}
                          {...{ item, typed: value, isMarked: item === active }}
                          isPill={group.isPills === true}
                          onPick={() => pick(item)}
                        />
                      ))}
                    </div>
                    {group.note ? (
                      <p className="m-0 px-4 pt-2 text-caption text-text-secondary">{group.note}</p>
                    ) : null}
                  </div>
                ))}
            </div>
            {children}
          </div>
          <Keys keys={keys} />
        </Base.Popup>
      </Base.Portal>
    </Base.Root>
  );
}

function Option({
  id,
  item,
  typed,
  isMarked,
  isPill,
  onPick,
}: {
  id: string;
  item: FindBoxItem;
  typed: string;
  isMarked: boolean;
  isPill: boolean;
  onPick: () => void;
}) {
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: the field has the focus and its keys pick
    <div
      id={id}
      role="option"
      tabIndex={-1}
      aria-selected={isMarked}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onPick}
      className={cn(
        "flex cursor-pointer items-center gap-3 px-4 hover:bg-bg-hover",
        isPill ? "rounded-full bg-bg-surface py-2" : "py-2.5",
        isMarked && "bg-bg-brand-selected hover:bg-bg-brand-selected",
      )}
    >
      {item.icon && !isPill ? (
        <span aria-hidden="true" className="flex text-fg-icon">
          <Icon name={item.icon} size={18} />
        </span>
      ) : null}
      <FoundWords item={item} typed={typed} />{" "}
      {item.end || item.endLine ? (
        <span className="ms-auto shrink-0 text-end">
          <span
            className={cn(
              "block text-body-small tabular-nums",
              item.endLine ? "text-text-primary" : "text-text-link",
            )}
          >
            {item.end}
          </span>{" "}
          <span className="block text-caption">{item.endLine}</span>
        </span>
      ) : null}
      {item.hasPlus ? (
        <span aria-hidden="true" className="ms-auto flex shrink-0 text-text-link">
          <Icon name="plus" size={18} />
        </span>
      ) : null}
    </div>
  );
}

/** What the keys do. A phone's window has none. */
function Keys({ keys }: Pick<FindBoxProps, "keys">) {
  return (
    <p className="m-0 flex shrink-0 gap-4 border-0 border-t border-solid border-border-default px-4 py-2.5 text-caption font-[400] text-text-secondary max-[600px]:hidden">
      {keys.map(({ keys: names, words }) => (
        <span key={words} className="flex items-center gap-1">
          {names.map((name) => (
            <kbd
              key={name}
              className="box-border min-w-5 rounded-[6px] bg-bg-selected px-1.5 py-0.5 text-center font-sans text-caption text-text-primary"
            >
              {name}
            </kbd>
          ))}{" "}
          {words}
        </span>
      ))}
    </p>
  );
}
