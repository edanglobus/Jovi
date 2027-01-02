// When? on New job's one page (B1034): Now, or Other time, a small month and a clock that turns. The pick is the
// business's own clock, and it is kept as it is turned. Rules: shared's new-job-time.ts
import {
  businessClock,
  CLOCK_MINUTES,
  type ClockParts,
  clockHours,
  clockParts,
  minuteOf,
  timeAhead,
  timeToOpen,
  type WallClock,
} from "@jovi/shared";
import { ChoiceChips, DrawerNote, FloatPanel, MonthPick, TurnWheel } from "@jovi/ui/web";
import { useRef, useState } from "react";
import { t } from "../../../i18n";
import { useNow } from "../../ui";
import type { NewJobForm } from "../hooks/use-new-job";
import { atTime, NOW_PART, startWords } from "../when-choices";

export function WhenPart({ form }: { form: NewJobForm }) {
  const { draft, errors, update, zone } = form;
  const { timeZone } = zone;
  const now = useNow();
  const chips = useRef<HTMLDivElement>(null);
  const [isOpen, setOpen] = useState(false);
  const at = draft.when === "now" ? null : draft.scheduledAt;
  const press = (value: "now" | "other" | null) => {
    if (value === "now") {
      setOpen(false);
      return update({ ...draft, ...NOW_PART });
    }
    // The picked pill, pressed again, opens the month; Now stays.
    if (value !== null || at) setOpen((open) => !open);
  };
  return (
    <div data-field="when">
      <div ref={chips}>
        <ChoiceChips
          isTitle
          label={t("newJob.when.ask")}
          choices={[
            { value: "now", label: t("newJob.when.now") },
            {
              value: "other",
              label: at && timeZone ? startWords(at, now, timeZone) : t("newJob.when.other"),
            },
          ]}
          picked={at ? "other" : "now"}
          onPick={press}
          error={errors.scheduledAt}
          errorPath="scheduledAt"
        />
      </div>
      <FloatPanel
        label={t("newJob.page.start")}
        isOpen={isOpen}
        onClose={() => setOpen(false)}
        anchor={chips}
      >
        {timeZone ? (
          <TimePick
            form={form}
            timeZone={timeZone}
            onPick={(next) => update({ ...draft, ...atTime(next) })}
          />
        ) : (
          <DrawerNote role="status">
            {t(zone.zone === "failed" ? "newJob.zoneFailed" : "newJob.zoneLoading")}
          </DrawerNote>
        )}
      </FloatPanel>
    </div>
  );
}

const twoDigits = (value: number) => String(value).padStart(2, "0");

function TimePick({
  form: { draft },
  timeZone,
  onPick,
}: {
  form: NewJobForm;
  timeZone: string;
  onPick: (at: string) => void;
}) {
  const now = new Date();
  const today = businessClock(now, timeZone).day;
  // As it was turned: what is saved may be later, when that time has passed.
  const [wall, setWall] = useState<WallClock>(() => timeToOpen(draft, now, timeZone));
  const turn = (next: WallClock) => {
    setWall(next);
    onPick(timeAhead(next, new Date(), timeZone));
  };
  const parts = clockParts(wall.minute);
  const hourWords = (hour: number) => (parts.half ? String(hour) : twoDigits(hour));
  const turnTo = (next: Partial<ClockParts>) =>
    turn({ ...wall, minute: minuteOf({ ...parts, ...next }) });
  return (
    <>
      <div className="rounded-sheet bg-bg-surface p-2">
        <MonthPick
          value={wall.day}
          today={today}
          min={today}
          words={{
            earlier: t("time.earlierMonth"),
            later: t("time.laterMonth"),
            today: t("time.today"),
          }}
          isWide
          onPick={(day) => turn({ ...wall, day })}
        />
      </div>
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
    </>
  );
}
