// Web DaySpanPicker (B945, design/v4/servlex-look): the first and the last day, in two months side by side and one in a
// phone's window. One press is a whole answer, one day; the next one makes it a span.
import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import { MonthTable, moved, type SpanPart } from "./MonthTable";
import { addMonths, monthOf, monthText } from "./month-days";
import { StepButton } from "./StepButton";
import { useMedia } from "./use-media";

/** Both days are in it; "yyyy-mm-dd". */
export type DaySpan = { from: string; to: string };

export type DaySpanPickerProps = {
  value: DaySpan | null;
  onValueChange: (span: DaySpan) => void;
  today: string;
  words: { earlier: string; later: string };
};

function partIn(span: DaySpan | null, day: string): SpanPart {
  if (!span || day < span.from || day > span.to) return null;
  if (span.from === span.to) return "both";
  if (day === span.from) return "start";
  return day === span.to ? "end" : "middle";
}

export function DaySpanPicker({ value, onValueChange, today, words }: DaySpanPickerProps) {
  const isNarrow = useMedia("(max-width: 600px)");
  const [day, setDay] = useState(value?.to ?? today);
  // The month on the left. This one is last: jobs to look for are mostly behind.
  const [first, setFirst] = useState(() =>
    addMonths(value?.from ?? today, value || isNarrow ? 0 : -1),
  );
  /** The first of two days; null: the next press starts again. */
  const [start, setStart] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const byKey = useRef(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when a key moved the day
  useEffect(() => {
    if (byKey.current) box.current?.querySelector<HTMLElement>(`[data-day="${day}"]`)?.focus();
    byKey.current = false;
  }, [day]);

  const months = isNarrow ? [first] : [first, addMonths(first, 1)];
  const isShown = (one: string) => months.some((month) => monthOf(month) === monthOf(one));
  /** So Tab always reaches a day, also after the months moved without it. */
  const focusDay = isShown(day) ? day : first;
  const press = (event: KeyboardEvent) => {
    const next = moved(event.key, focusDay);
    if (next === undefined) return;
    event.preventDefault();
    byKey.current = next !== day;
    setDay(next);
    if (!isShown(next)) setFirst(addMonths(next, next < first || isNarrow ? 0 : -1));
  };
  const pick = (one: string) => {
    setDay(one);
    if (start === null) {
      setStart(one);
      onValueChange({ from: one, to: one });
      return;
    }
    setStart(null);
    onValueChange(one < start ? { from: one, to: start } : { from: start, to: one });
  };
  const go = (count: number) => setFirst(addMonths(first, count));
  return (
    <div ref={box} className="flex gap-8 font-sans">
      {months.map((month, index) => (
        <div key={month} className="flex min-w-0 flex-1 flex-col gap-2">
          <div className="grid grid-cols-[36px_1fr_36px] items-center">
            <span>
              {index === 0 ? (
                <StepButton
                  icon="chevron-back"
                  step={{ label: words.earlier, onPress: () => go(-1) }}
                />
              ) : null}
            </span>
            <span aria-live="polite" className="text-center text-label text-text-primary">
              {monthText(month)}
            </span>
            {index === months.length - 1 ? (
              <StepButton
                icon="chevron-forward"
                step={{ label: words.later, onPress: () => go(1) }}
              />
            ) : null}
          </div>
          <MonthTable
            {...{ today, focusDay }}
            isWide
            day={month}
            isOn={(one) => partIn(value, one) !== null}
            partOf={(one) => partIn(value, one)}
            onPick={pick}
            onKeyDown={press}
          />
        </div>
      ))}
    </div>
  );
}
