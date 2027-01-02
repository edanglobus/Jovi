// When their last job was: a ready answer, or the person's own days, where either end can stay open.
import { type CustomerFilters, customerLastJobs, lastJobText } from "@jovi/shared";
import { GroupCard, ListRow } from "@jovi/ui";
import { useState } from "react";
import { t } from "../../../i18n";
import { dayOfPick, pickerDate } from "../../job-time";
import { PickerField } from "../../picker-field";

type LastJob = CustomerFilters["lastJob"];

export function LastJobChoices({
  lastJob,
  today,
  onLastJob,
}: {
  lastJob: LastJob;
  today: string;
  onLastJob: (next: LastJob) => void;
}) {
  // "Pick days" before a day is picked: the list keeps what it shows.
  const [isPicking, setIsPicking] = useState(false);
  const days = typeof lastJob === "object" ? lastJob : undefined;
  const hasDays = isPicking || days !== undefined;
  const pick = (next: LastJob) => () => {
    setIsPicking(false);
    onLastJob(next);
  };
  const field = (end: "from" | "to", onDay: (day: string) => void) => {
    const day = days?.[end];
    return (
      <PickerField
        isRow
        label={t(`customers.filter.${end}`)}
        text={day ? lastJobText({ from: day, to: day }, today, t) : t("customers.filter.anyTime")}
        mode="date"
        value={pickerDate({ day: day ?? today, minute: 0 })}
        {...(end === "to" &&
          days?.from !== undefined && { minimum: pickerDate({ day: days.from, minute: 0 }) })}
        error={null}
        onPick={(picked) => onDay(dayOfPick(picked))}
      />
    );
  };
  return (
    <>
      <GroupCard>
        <ListRow
          title={t("customers.filter.anyTime")}
          picked={!hasDays && lastJob === undefined}
          onPress={pick(undefined)}
        />
        {customerLastJobs.map((one) => (
          <ListRow
            key={one}
            title={t(`customers.filter.${one}`)}
            picked={!hasDays && lastJob === one}
            onPress={pick(one)}
          />
        ))}
        <ListRow
          title={t("customers.filter.pickDays")}
          picked={hasDays}
          onPress={() => setIsPicking(true)}
        />
      </GroupCard>
      {hasDays ? (
        <GroupCard>
          {field("from", (from) =>
            // An end before the new start would ask for no day at all.
            onLastJob({ from, ...(days?.to !== undefined && days.to >= from && { to: days.to }) }),
          )}
          {field("to", (to) => onLastJob({ ...days, to }))}
        </GroupCard>
      ) : null}
    </>
  );
}
