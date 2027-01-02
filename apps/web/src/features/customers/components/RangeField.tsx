// Two numbers as typed. The list asks a moment after the last key, or when the person leaves the field, and only
// with numbers that make sense.
import { type CustomerNumberPart, type NumberRange, rangeTexts, readRange } from "@jovi/shared";
import { FilterRange } from "@jovi/ui/web";
import { useEffect, useRef, useState } from "react";
import { t } from "../../../i18n";

const AFTER_LAST_KEY_MS = 500;
const sameRange = (one: NumberRange | undefined, other: NumberRange | undefined) =>
  one?.from === other?.from && one?.to === other?.to;

export function RangeField({
  part,
  range,
  onRange,
}: {
  part: CustomerNumberPart;
  range: NumberRange | undefined;
  onRange: (next: NumberRange | undefined) => void;
}) {
  const [held, setHeld] = useState(range);
  const [typed, setTyped] = useState(() => rangeTexts(part, range));
  const [isSettled, setIsSettled] = useState(true);
  // Changed from outside, by a chip, a kept mix or Clear all: the fields say that.
  if (!sameRange(held, range)) {
    setHeld(range);
    setTyped(rangeTexts(part, range));
    setIsSettled(true);
  }
  const read = readRange(part, typed);
  const apply = () => {
    setIsSettled(true);
    if (!read.ok || sameRange(read.range, range)) return;
    setHeld(read.range);
    onRange(read.range);
  };
  const latest = useRef(apply);
  latest.current = apply;
  // biome-ignore lint/correctness/useExhaustiveDependencies: every key starts the wait again
  useEffect(() => {
    if (isSettled) return;
    const wait = setTimeout(() => latest.current(), AFTER_LAST_KEY_MS);
    return () => clearTimeout(wait);
  }, [typed, isSettled]);
  return (
    <FilterRange
      title={t(`customers.filter.${part}`)}
      {...typed}
      words={{
        from: t("customers.filter.from"),
        to: t("customers.filter.to"),
        any: t("customers.filter.any"),
        between: t("customers.filter.between"),
      }}
      inputMode={part === "jobCount" ? "numeric" : "decimal"}
      error={isSettled && !read.ok ? t(`customers.filter.${read.problem}`) : undefined}
      onChange={(next) => {
        setTyped(next);
        setIsSettled(false);
      }}
      onDone={() => {
        apply();
        // "3000" becomes "$3,000" once the person is done with it.
        if (read.ok) setTyped(rangeTexts(part, read.range));
      }}
    />
  );
}
