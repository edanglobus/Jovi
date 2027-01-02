// Web DatePicker (B625): a field that says its day in words and opens a month to pick from. The look of
// Select, the float of Menu. Keys follow the ARIA date picker: arrows, Home, End, Page Up and Down.
import { Popover } from "@base-ui/react/popover";
import { type KeyboardEvent, useEffect, useId, useRef, useState } from "react";
import { cn } from "./cn";
import { ROW_INPUT, useFieldLook } from "./FieldCard";
import { FieldLine } from "./FieldLine";
import { Icon } from "./Icon";
import { FLOAT_SHADOW } from "./layer";
import { MonthTable, moved } from "./MonthTable";
import { addMonths, dayText, monthOf, monthText } from "./month-days";
import { StepButton } from "./StepButton";

export type DatePickerProps = {
  label: string;
  /** "yyyy-mm-dd"; "" while none is picked. */
  value: string;
  onValueChange: (day: string) => void;
  /** Shown while no day is picked ("Pick a day"). */
  placeholder: string;
  /** The day it is where the job is; marked in the month. */
  today: string;
  /** The first day that can be picked; earlier ones are off. */
  min?: string | undefined;
  /** `earlier` and `later` name the arrows; `today` goes before today's date ("Today, Dec 27"). */
  words: { earlier: string; later: string; today: string };
  name?: string;
  disabled?: boolean;
  /** A short line under the field; an error takes its place. */
  hint?: string | undefined;
  error?: string | undefined;
  /** The request field the error is about (`data-error` on its line). */
  errorPath?: string;
};

/** One month with its arrows, in the open. */
export type MonthPickProps = Pick<DatePickerProps, "value" | "today" | "min" | "words"> & {
  onPick: (day: string) => void;
  /** The days share the width there is. */
  isWide?: boolean;
};

export function MonthPick({ value, today, min, words, onPick, isWide = false }: MonthPickProps) {
  const first = [value, today, min ?? ""].find((day) => day !== "" && !(min && day < min)) ?? today;
  // The one day Tab reaches; the month around it shows.
  const [day, setDay] = useState(first);
  const box = useRef<HTMLDivElement>(null);
  const byKey = useRef(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when a key moved the day
  useEffect(() => {
    if (byKey.current) box.current?.querySelector<HTMLElement>(`[data-day="${day}"]`)?.focus();
    byKey.current = false;
  }, [day]);

  const go = (next: string, withFocus = false) => {
    const to = min && next < min ? min : next;
    // A key that moves nothing must not take the focus on the next move, which may be an arrow button's.
    byKey.current = withFocus && to !== day;
    setDay(to);
  };
  const press = (event: KeyboardEvent) => {
    const next = moved(event.key, day);
    if (next === undefined) return;
    event.preventDefault();
    go(next, true);
  };
  const isFirst = min !== undefined && monthOf(day) <= monthOf(min);
  return (
    <div ref={box} className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <StepButton
          icon="chevron-back"
          step={{
            label: words.earlier,
            ...(!isFirst && { onPress: () => go(addMonths(day, -1)) }),
          }}
        />
        <span aria-live="polite" className="text-label text-text-primary">
          {monthText(day)}
        </span>
        <StepButton
          icon="chevron-forward"
          step={{ label: words.later, onPress: () => go(addMonths(day, 1)) }}
        />
      </div>
      <MonthTable
        {...{ day, today, min, onPick, isWide }}
        focusDay={day}
        isOn={(one) => one === value}
        onKeyDown={press}
      />
    </div>
  );
}

const BOX =
  "m-0 box-border h-10 w-full rounded-control border border-solid border-border-strong bg-bg-surface px-3 font-sans text-body-small text-text-primary outline-none focus:border-border-brand focus:ring-4 focus:ring-focus-ring disabled:opacity-50 max-[600px]:text-body";

export function DatePicker({
  label,
  value,
  onValueChange,
  placeholder,
  today,
  min,
  words,
  name,
  disabled = false,
  hint,
  error,
  errorPath,
}: DatePickerProps) {
  const look = useFieldLook();
  const { isRow } = look;
  const id = useId();
  const [open, setOpen] = useState(false);
  const popup = useRef<HTMLDivElement>(null);
  const shown = value === "" ? placeholder : dayText(value, today, words.today);
  const lineId = error || hint ? `${id}-line` : undefined;
  return (
    <div className={cn("flex flex-col gap-1.5 font-sans", look.around)}>
      <span id={`${id}-label`} className={look.label}>
        {label}
      </span>
      <Popover.Root open={open} onOpenChange={setOpen}>
        <Popover.Trigger
          name={name}
          value={value}
          disabled={disabled}
          aria-label={`${label}: ${shown}`}
          aria-describedby={lineId}
          className={cn(
            "flex cursor-pointer items-center justify-between gap-2 text-start disabled:cursor-default",
            isRow ? cn(ROW_INPUT, "h-6") : BOX,
            value === "" && "text-text-placeholder dark:text-text-quaternary",
            error && !isRow && "border-status-danger",
          )}
        >
          <span className="min-w-0 truncate">{shown}</span>
          <span aria-hidden="true" className="flex text-fg-icon">
            <Icon name="calendar" size={16} />
          </span>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Positioner sideOffset={4} align="start" className="z-50 outline-none">
            <Popover.Popup
              ref={popup}
              aria-label={label}
              initialFocus={() => popup.current?.querySelector<HTMLElement>('[tabindex="0"]')}
              className={cn(
                "m-0 box-border max-h-(--available-height) overflow-y-auto rounded-card border border-solid border-border-default bg-bg-surface p-3 font-sans outline-none",
                "origin-[var(--transform-origin)] transition-[opacity,scale] duration-150 data-starting-style:scale-[0.98] data-starting-style:opacity-0 data-ending-style:opacity-0 motion-reduce:transition-none",
                FLOAT_SHADOW,
              )}
            >
              <MonthPick
                {...{ value, today, min, words }}
                onPick={(day) => {
                  onValueChange(day);
                  setOpen(false);
                }}
              />
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
      <FieldLine id={lineId} {...{ hint, error, errorPath }} />
    </div>
  );
}
