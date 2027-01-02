// When? on New job's one page (B1033): Now, or Other time, a small month and a clock that turns. The pick is the
// business's own clock, and it is kept as it is turned. Rules: shared's new-job-time.ts
import {
  addMonths,
  businessClock,
  CLOCK_MINUTES,
  type ClockParts,
  clockHours,
  clockParts,
  DEFAULT_LOCALE,
  dateTimeFormat,
  minuteOf,
  pickMonth,
  timeAhead,
  timeToOpen,
  type WallClock,
} from "@jovi/shared";
import { Button, ChoiceChips, FormNote, MonthPick, space, TurnWheel } from "@jovi/ui";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { t } from "../../../i18n";
import { BottomSheet } from "../../shell";
import type { NewJobDraft } from "../form";
import type { NewJobForm } from "../hooks/use-new-job";
import { startWords } from "../page";
import { deviceTimeZone, whenNote, whenRowText } from "../when";

type Fields = Pick<NewJobForm, "errors" | "pickNow" | "edit" | "zone">;

export function WhenPart({ form, draft }: { form: Fields; draft: NewJobDraft }) {
  const { zone, errors } = form;
  const { timeZone } = zone;
  const [isOpen, setOpen] = useState(false);
  const [wasBlocked, setWasBlocked] = useState(false);
  const at = draft.when === "now" ? null : draft.scheduledAt;
  const note = wasBlocked || at ? whenNote(zone) : null;
  const phoneZone = deviceTimeZone();
  const pick = (scheduledAt: string) =>
    form.edit(
      (current) => ({
        ...current,
        when: "scheduled",
        scheduledAt,
        pickedZone: timeZone ?? null,
      }),
      ["scheduledAt"],
    );
  const press = (value: "now" | "other" | null) => {
    if (value === "now") return form.pickNow();
    // The picked pill, pressed again, opens the sheet; Now stays.
    if (value === null && !at) return;
    setWasBlocked(timeZone === undefined);
    setOpen(timeZone !== undefined);
  };
  return (
    <View style={styles.part}>
      <ChoiceChips
        label={t("newJob.when.ask")}
        choices={[
          { value: "now", label: t("newJob.when.now") },
          {
            value: "other",
            label: at && timeZone ? startWords(at, new Date(), timeZone) : t("newJob.when.other"),
          },
        ]}
        picked={at ? "other" : "now"}
        onPick={press}
        error={errors.scheduledAt}
      />
      {at && timeZone !== undefined && timeZone !== phoneZone ? (
        <FormNote>
          {whenRowText(at, { businessTimeZone: timeZone, deviceTimeZone: phoneZone })}
        </FormNote>
      ) : null}
      {note ? <FormNote announce>{note}</FormNote> : null}
      {note && zone.failed ? (
        <Button variant="secondary" size="sm" style={styles.start} onPress={zone.readAgain}>
          {t("newJob.retry")}
        </Button>
      ) : null}
      {isOpen && timeZone ? (
        <TimeSheet draft={draft} timeZone={timeZone} onPick={pick} onClose={() => setOpen(false)} />
      ) : null}
    </View>
  );
}

const utcNoon = (day: string) => new Date(`${day}T12:00:00.000Z`);
const inUtc = (options: Intl.DateTimeFormatOptions) =>
  dateTimeFormat(DEFAULT_LOCALE, { ...options, timeZone: "UTC" });
/** Any week that starts on a Monday. */
const WEEK = Array.from({ length: 7 }, (_, index) => utcNoon(`2024-01-0${index + 1}`));
const twoDigits = (value: number) => String(value).padStart(2, "0");

function TimeSheet({
  draft,
  timeZone,
  onPick,
  onClose,
}: {
  draft: NewJobDraft;
  timeZone: string;
  onPick: (at: string) => void;
  onClose: () => void;
}) {
  const now = new Date();
  const today = businessClock(now, timeZone).day;
  // As it was turned: what is saved may be later, when that time has passed.
  const [wall, setWall] = useState<WallClock>(() => timeToOpen(draft, now, timeZone));
  const [month, setMonth] = useState(() => wall.day.slice(0, 7));
  const turn = (next: WallClock) => {
    setWall(next);
    onPick(timeAhead(next, new Date(), timeZone));
  };
  const shown = pickMonth(month, today);
  const title = inUtc({ month: "long", year: "numeric" }).format(utcNoon(`${month}-01`));
  const parts = clockParts(wall.minute);
  const hourWords = (hour: number) => (parts.half ? String(hour) : twoDigits(hour));
  const turnTo = (part: Partial<ClockParts>) =>
    turn({ ...wall, minute: minuteOf({ ...parts, ...part }) });
  return (
    <BottomSheet
      title={t("newJob.page.start")}
      closeLabel={t("newJob.page.close")}
      onClose={onClose}
      footer={
        <Button
          onPress={() => {
            turn(wall);
            onClose();
          }}
        >
          {startWords(timeAhead(wall, now, timeZone), now, timeZone)}
        </Button>
      }
    >
      <MonthPick
        title={title}
        weekdays={WEEK.map((day) => inUtc({ weekday: "narrow" }).format(day))}
        startsAfter={shown.startsAfter}
        days={shown.days.map((one) => ({
          ...one,
          title: inUtc({ weekday: "long", month: "long", day: "numeric" }).format(utcNoon(one.day)),
        }))}
        picked={wall.day}
        onPick={(day) => turn({ ...wall, day })}
        before={{
          label: t("newJob.page.monthBefore"),
          onPress: shown.isFirst ? undefined : () => setMonth(addMonths(month, -1)),
        }}
        after={{
          label: t("newJob.page.monthAfter"),
          onPress: () => setMonth(addMonths(month, 1)),
        }}
      />
      <TurnWheel
        columns={[
          {
            id: "hour",
            label: t("newJob.page.hour"),
            values: clockHours().map(hourWords),
            picked: hourWords(parts.hour),
            onPick: (hour) => turnTo({ hour: Number(hour) }),
            join: ":",
          },
          {
            id: "minute",
            label: t("newJob.page.minutes"),
            values: CLOCK_MINUTES.map(twoDigits),
            picked: twoDigits(parts.minute),
            onPick: (minute) => turnTo({ minute: Number(minute) }),
          },
          // A 24-hour clock has none.
          ...(parts.half
            ? [
                {
                  id: "half",
                  label: t("newJob.page.half"),
                  values: ["AM", "PM"],
                  picked: parts.half,
                  onPick: (half: string) => turnTo({ half: half === "PM" ? "PM" : "AM" }),
                },
              ]
            : []),
        ]}
      />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  part: { gap: space.sm },
  start: { alignSelf: "flex-start" },
});
