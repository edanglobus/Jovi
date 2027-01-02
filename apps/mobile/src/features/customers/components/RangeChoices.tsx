// Two numbers as typed, and ready answers under them. The list asks a moment after the last key, or when the person
// leaves the field, and only with numbers that make sense.
import {
  type CustomerNumberPart,
  type NumberRange,
  READY_RANGES,
  rangeText,
  rangeTexts,
  readRange,
} from "@jovi/shared";
import { ChoiceChips, RangeFields } from "@jovi/ui";
import { useEffect, useRef, useState } from "react";
import { t } from "../../../i18n";

const AFTER_LAST_KEY_MS = 500;
const ANY = "any";
const sameRange = (one: NumberRange | undefined, other: NumberRange | undefined) =>
  one?.from === other?.from && one?.to === other?.to;

export function RangeChoices({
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
  // Changed by a ready answer or Clear: the fields say that.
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
  const ready = READY_RANGES[part];
  const on = ready.findIndex((one) => sameRange(one, range));
  return (
    <>
      <RangeFields
        label={t(`customers.filter.${part}`)}
        {...typed}
        words={{
          from: t("customers.filter.from"),
          to: t("customers.filter.to"),
          any: t("customers.filter.any"),
        }}
        inputMode={part === "jobCount" ? "numeric" : "decimal"}
        error={isSettled && !read.ok ? t(`customers.filter.${read.problem}`) : undefined}
        onChange={(next) => {
          setTyped(next);
          setIsSettled(false);
        }}
        onDone={() => {
          apply();
          if (read.ok) setTyped(rangeTexts(part, read.range));
        }}
      />
      <ChoiceChips
        hideLabel
        label={t(`customers.filter.${part}`)}
        choices={[
          { value: ANY, label: t("customers.filter.any") },
          ...ready.map((one, index) => ({
            value: String(index),
            label: rangeText(part, one, t),
          })),
        ]}
        picked={range === undefined ? ANY : on < 0 ? null : String(on)}
        onPick={(pressed) => {
          // A half typed number goes too.
          setTyped(rangeTexts(part, undefined));
          setHeld(undefined);
          onRange(pressed === null || pressed === ANY ? undefined : ready[Number(pressed)]);
        }}
      />
    </>
  );
}
