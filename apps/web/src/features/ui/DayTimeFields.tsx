// The day and the time of a job (B625): New job and Edit job. Both are picked, never typed, in the
// business's wall time. Times come in quarter hours, the working day first.
import { businessClock, hourText, minuteText } from "@jovi/shared";
import { DatePicker, Select, type SelectOption } from "@jovi/ui/web";
import { type TextKey, t } from "../../i18n";

const STEP_MINUTES = 15;
/** Parts of the day in the order a job is booked; the night after midnight comes last. */
const PARTS: readonly { word: TextKey; from: number; to: number }[] = [
  { word: "time.morning", from: 6 * 60, to: 12 * 60 },
  { word: "time.afternoon", from: 12 * 60, to: 17 * 60 },
  { word: "time.evening", from: 17 * 60, to: 24 * 60 },
  { word: "time.night", from: 0, to: 6 * 60 },
];

/**
 * The times of a day as minutes since midnight. `shown` is always there, off the quarter hours too;
 * `after`: only the ones later than it (today).
 */
export function timeOptions(shown: number | null, after?: number): SelectOption[] {
  const steps = new Set(
    Array.from({ length: (24 * 60) / STEP_MINUTES }, (_, index) => index * STEP_MINUTES).filter(
      (minute) => after === undefined || minute > after,
    ),
  );
  if (shown !== null) steps.add(shown);
  const all = [...steps].sort((a, b) => a - b);
  return PARTS.flatMap(({ word, from, to }) =>
    all
      .filter((minute) => minute >= from && minute < to)
      .map((minute) => ({
        value: String(minute),
        label: minuteText(minute),
        group: t(word, { midnight: hourText(0) }),
      })),
  );
}

type FieldProps = {
  name: string;
  label: string;
  /** null: the business time zone isn't known yet, so nothing can be picked. */
  timeZone: string | null;
  hint?: string | undefined;
  error?: string | undefined;
};

export function DayField({
  day,
  timeZone,
  onPick,
  min,
  disabled = false,
  errorPath = "scheduledAt",
  ...field
}: FieldProps & {
  day: string;
  /** The first day that can be picked; left out: today. */
  min?: string | undefined;
  disabled?: boolean;
  errorPath?: string;
  onPick: (day: string) => void;
}) {
  const today = businessClock(new Date(), timeZone ?? "UTC").day;
  return (
    <DatePicker
      {...field}
      value={day}
      onValueChange={onPick}
      placeholder={t("time.pickDay")}
      today={today}
      min={min ?? today}
      disabled={disabled || timeZone === null}
      words={{
        earlier: t("time.earlierMonth"),
        later: t("time.laterMonth"),
        today: t("time.today"),
      }}
      errorPath={errorPath}
    />
  );
}

export function TimeField({
  minute,
  day,
  timeZone,
  onPick,
  ...field
}: FieldProps & {
  minute: number | null;
  /** The picked day: today leaves out the times that passed. */
  day: string;
  onPick: (minute: number) => void;
}) {
  const now = businessClock(new Date(), timeZone ?? "UTC");
  const times = timeOptions(minute, day === now.day ? now.minute : undefined);
  return (
    <Select
      {...field}
      // Gone once a time is picked: a job's time is changed, never emptied.
      options={minute === null ? [{ value: "", label: t("time.pickTime") }, ...times] : times}
      value={minute === null ? "" : String(minute)}
      disabled={timeZone === null}
      onChange={({ target }) => target.value !== "" && onPick(Number(target.value))}
      errorPath="scheduledAt"
    />
  );
}
