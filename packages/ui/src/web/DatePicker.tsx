// Web DatePicker (B625): a field that says its day in words and opens a month to pick from. The look of
// Select, the float of Menu. Keys follow the ARIA date picker: arrows, Home, End, Page Up and Down.
import { Popover } from "@base-ui/react/popover";
import { addDays, weekStart } from "@jovi/shared";
import { type KeyboardEvent, useEffect, useId, useRef, useState } from "react";
import { cn } from "./cn";
import { fieldLook, ROW_INPUT, useIsRow } from "./FieldCard";
import { FieldLine } from "./FieldLine";
import { Icon } from "./Icon";
import { FLOAT_SHADOW } from "./layer";
import {
  addMonths,
  dayText,
  fullDayText,
  monthOf,
  monthText,
  monthWeeks,
  sameDateIn,
  weekdayText,
} from "./month-days";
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

/** Where a key moves from `day`; undefined for a key the month does not use. */
function moved(key: string, day: string): string | undefined {
  switch (key) {
    case "ArrowLeft":
      return addDays(day, -1);
    case "ArrowRight":
      return addDays(day, 1);
    case "ArrowUp":
      return addDays(day, -7);
    case "ArrowDown":
      return addDays(day, 7);
    case "Home":
      return weekStart(day);
    case "End":
      return addDays(weekStart(day), 6);
    case "PageUp":
      return sameDateIn(day, -1);
    case "PageDown":
      return sameDateIn(day, 1);
    default:
      return undefined;
  }
}

type MonthProps = Pick<DatePickerProps, "value" | "today" | "min" | "words"> & {
  onPick: (day: string) => void;
};

const DAY =
  "m-0 box-border flex size-9 cursor-pointer items-center justify-center rounded-full border border-solid border-transparent bg-transparent p-0 font-sans text-body-small text-text-primary tabular-nums outline-none hover:bg-bg-selected focus-visible:ring-4 focus-visible:ring-focus-ring";

function Month({ value, today, min, words, onPick }: MonthProps) {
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
  const weeks = monthWeeks(day);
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
      <table aria-label={monthText(day)} className="border-collapse" onKeyDown={press}>
        <thead>
          <tr>
            {weeks[0]?.map((one) => (
              <th
                key={one}
                scope="col"
                className="size-9 p-0 text-caption font-[400] text-text-tertiary"
              >
                {weekdayText(one)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week) => (
            <tr key={week[0]}>
              {week.map((one) => (
                <td key={one} className="p-0">
                  {monthOf(one) === monthOf(day) ? (
                    <button
                      type="button"
                      data-day={one}
                      aria-label={fullDayText(one)}
                      aria-pressed={one === value}
                      aria-current={one === today ? "date" : undefined}
                      disabled={min !== undefined && one < min}
                      tabIndex={one === day ? 0 : -1}
                      onClick={() => onPick(one)}
                      className={cn(
                        DAY,
                        "disabled:cursor-default disabled:bg-transparent disabled:text-text-placeholder",
                        one === today && "border-border-strong",
                        one === value && "bg-fg-brand text-text-on-action hover:bg-fg-brand",
                      )}
                    >
                      {Number(one.slice(8))}
                    </button>
                  ) : null}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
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
  const isRow = useIsRow();
  const look = fieldLook(isRow);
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
              <Month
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
