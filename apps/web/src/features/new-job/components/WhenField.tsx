// When (B81, B380, B625): Now, a time later today, or a day and a time, in the business time zone.
import { todayIn, type When, whenChoices } from "@jovi/shared";
import { DrawerPair, Segmented } from "@jovi/ui/web";
import { useState } from "react";
import { t } from "../../../i18n";
import { DayField, TimeField } from "../../ui";
import type { NewJobForm } from "../hooks/use-new-job";
import { type DayTime, dayTimeOf, noDayTime, scheduledAtOf } from "../when";

export function WhenField({ form }: { form: NewJobForm }) {
  const { draft, errors, zone } = form;
  const { timeZone } = zone;
  // Half a pick (a day with no time yet) is no time to send, so it lives here, not in the draft.
  const [half, setHalf] = useState<DayTime>(noDayTime);
  const shown = dayTimeOf(draft.scheduledAt, timeZone) ?? half;
  const isToday = draft.when === "today";

  const change = (when: When, next: DayTime) => {
    const full =
      when === "today" && timeZone ? { ...next, day: todayIn(new Date(), timeZone) } : next;
    setHalf(full);
    form.update({
      ...draft,
      when,
      scheduledAt: timeZone ? scheduledAtOf(full, timeZone) : draft.scheduledAt,
    });
  };
  const pick = (when: When) =>
    // Now drops a picked time, so it is never sent.
    when === "now" ? form.update({ ...draft, when, scheduledAt: null }) : change(when, shown);

  const note =
    zone.zone === "loading"
      ? t("newJob.zoneLoading")
      : zone.zone === "failed"
        ? t("newJob.zoneFailed")
        : undefined;
  // Say what is missing under the field that misses it.
  const isRefused = errors.scheduledAt !== undefined;
  const isMissing = isRefused && draft.scheduledAt === null;
  const dayError = isMissing && shown.day === "" ? t("time.pickDay") : undefined;
  const timeError = isMissing
    ? shown.minute === null
      ? t("time.pickTime")
      : undefined
    : errors.scheduledAt;
  const time = (
    <TimeField
      name="time"
      label={t("newJob.when.time")}
      timeZone={timeZone}
      day={shown.day}
      minute={shown.minute}
      onPick={(minute) => change(draft.when, { ...shown, minute })}
      hint={isToday ? note : undefined}
      error={timeError}
    />
  );
  return (
    <div data-field="when" style={{ display: "grid", gap: "var(--space-lg)" }}>
      <Segmented
        field
        label={t("newJob.when")}
        options={whenChoices.map((value) => ({ value, label: t(`newJob.when.${value}`) }))}
        value={draft.when}
        onValueChange={pick}
      />
      {draft.when === "now" ? null : isToday ? (
        time
      ) : (
        <DrawerPair>
          <DayField
            name="day"
            label={t("newJob.when.day")}
            timeZone={timeZone}
            day={shown.day}
            onPick={(day) => change(draft.when, { ...shown, day })}
            hint={note}
            error={dayError}
          />
          {time}
        </DrawerPair>
      )}
    </div>
  );
}
