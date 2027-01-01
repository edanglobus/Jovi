// One month of days as a table, for DatePicker and DaySpanPicker. Weeks start on Monday.
import { addDays, weekStart } from "@jovi/shared";
import type { KeyboardEvent } from "react";
import { cn } from "./cn";
import { fullDayText, monthOf, monthText, monthWeeks, sameDateIn, weekdayText } from "./month-days";

/** Where a key moves from `day`; undefined for a key the month does not use. */
export function moved(key: string, day: string): string | undefined {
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

const DAY =
  "m-0 box-border flex size-9 cursor-pointer items-center justify-center rounded-full border border-solid border-transparent bg-transparent p-0 font-sans text-body-small text-text-primary tabular-nums outline-none hover:bg-bg-selected focus-visible:ring-4 focus-visible:ring-focus-ring";

/** `start` and `end` of a span, and the days between them. */
export type SpanPart = "start" | "end" | "both" | "middle" | null;

const PART: Record<Exclude<SpanPart, null>, string> = {
  start: "bg-linear-to-r from-transparent from-50% to-bg-brand-selected to-50% rtl:bg-linear-to-l",
  end: "bg-linear-to-l from-transparent from-50% to-bg-brand-selected to-50% rtl:bg-linear-to-r",
  both: "",
  middle: "bg-bg-brand-selected",
};

export function MonthTable({
  day,
  today,
  min,
  focusDay,
  isOn,
  partOf = () => null,
  onPick,
  onKeyDown,
  isWide = false,
}: {
  /** Any day of the month to show. */
  day: string;
  today: string;
  /** Earlier days are off. */
  min?: string | undefined;
  /** The one day Tab reaches. */
  focusDay: string;
  isOn: (day: string) => boolean;
  partOf?: (day: string) => SpanPart;
  onPick: (day: string) => void;
  onKeyDown: (event: KeyboardEvent) => void;
  /** The days share the width there is. */
  isWide?: boolean;
}) {
  const weeks = monthWeeks(day);
  return (
    <table
      aria-label={monthText(day)}
      className={cn("border-collapse", isWide && "w-full table-fixed")}
      onKeyDown={onKeyDown}
    >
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
            {week.map((one) => {
              if (monthOf(one) !== monthOf(day)) return <td key={one} className="p-0" />;
              const part = partOf(one);
              return (
                <td key={one} className="p-0 py-px">
                  <div className={cn("flex justify-center", part && PART[part])}>
                    <button
                      type="button"
                      data-day={one}
                      aria-label={fullDayText(one)}
                      aria-pressed={isOn(one)}
                      aria-current={one === today ? "date" : undefined}
                      disabled={min !== undefined && one < min}
                      tabIndex={one === focusDay ? 0 : -1}
                      onClick={() => onPick(one)}
                      className={cn(
                        DAY,
                        "disabled:cursor-default disabled:bg-transparent disabled:text-text-placeholder",
                        one === today && "border-border-strong",
                        isOn(one) &&
                          part !== "middle" &&
                          "bg-fg-brand text-text-on-action hover:bg-fg-brand",
                      )}
                    >
                      {Number(one.slice(8))}
                    </button>
                  </div>
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
