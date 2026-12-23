// When (B81, B380): Now, a time later today, or a day and a time, in the business time zone.
import { DrawerField, DrawerPair, Input, Segmented } from "@jovi/ui/web";
import { useState } from "react";
import { t } from "../../../i18n";
import { type When, whenChoices } from "../form";
import type { NewJobForm } from "../hooks/use-new-job";
import { type DayTime, dayTimeOf, noDayTime, scheduledAtOf, todayIn } from "../when";

export function WhenField({ form }: { form: NewJobForm }) {
  const { draft, errors, zone } = form;
  const { timeZone } = zone;
  // Half a pick (a day with no time yet) is no time to send, so it lives here, not in the draft.
  const [typed, setTyped] = useState<DayTime>(noDayTime);
  const shown = dayTimeOf(draft.scheduledAt, timeZone) ?? typed;
  const isToday = draft.when === "today";

  const change = (when: When, next: DayTime) => {
    const full =
      when === "today" && timeZone ? { ...next, day: todayIn(new Date(), timeZone) } : next;
    setTyped(full);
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
  const time = (
    <Input
      name="time"
      type="time"
      label={t("newJob.when.time")}
      disabled={timeZone === null}
      value={shown.time}
      onChange={(event) => change(draft.when, { ...shown, time: event.target.value })}
      {...(isToday && note && { hint: note })}
      // The day's own problem is the same one: it shows once, under the first box.
      error={isToday ? errors.scheduledAt : undefined}
      errorPath="scheduledAt"
    />
  );
  return (
    <div data-field="when">
      <DrawerField label={t("newJob.when")}>
        <Segmented
          fill
          label={t("newJob.when")}
          options={whenChoices.map((value) => ({ value, label: t(`newJob.when.${value}`) }))}
          value={draft.when}
          onValueChange={pick}
        />
        {draft.when === "now" ? null : (
          <DrawerPair>
            {isToday ? null : (
              <Input
                name="day"
                type="date"
                label={t("newJob.when.day")}
                disabled={timeZone === null}
                min={timeZone ? todayIn(new Date(), timeZone) : undefined}
                value={shown.day}
                onChange={(event) => change(draft.when, { ...shown, day: event.target.value })}
                {...(note && { hint: note })}
                error={errors.scheduledAt}
                errorPath="scheduledAt"
              />
            )}
            {time}
          </DrawerPair>
        )}
      </DrawerField>
    </div>
  );
}
