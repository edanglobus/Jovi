// The day, the time and the length of a job in Edit job. The new look has them as three rows of one card (B939,
// design/v4/servlex-look/30-on-one-job.webp); the length's choices open under it.
import type { JobDetail } from "@jovi/shared";
import { GroupCard } from "@jovi/ui";
import { useState } from "react";
import { t } from "../../../i18n";
import { useIsNewLook } from "../../appearance";
import { lengthText } from "../../job-time";
import { LengthChips } from "../../new-job";
import { PickerField, PillRow } from "../../picker-field";
import type { EditJobView } from "../edit-job";
import type { EditJobForm } from "../hooks/use-edit-job";
import { HourSheet } from "./HourSheet";

type Props = {
  job: JobDetail;
  timeZone: string;
  form: Pick<EditJobForm, "pickTime" | "pickLength">;
  view: Pick<EditJobView, "date" | "startTime" | "startTimeProblem" | "length" | "at">;
  /** The job's time as the phone's picker takes it. */
  shownAt: Date;
};

export function JobWhen({ job, timeZone, form, view, shownAt }: Props) {
  const isNewLook = useIsNewLook();
  const [isChoosing, setChoosing] = useState(false);
  const [isPickingHour, setPickingHour] = useState(false);
  const { minutes, problem } = view.length;
  const date = (
    <PickerField
      value={shownAt}
      onPick={form.pickTime}
      isRow={isNewLook}
      label={t(isNewLook ? "ownerJob.edit.day" : "ownerJob.edit.date")}
      text={view.date}
      mode="date"
      error={null}
    />
  );
  const chips = (
    <LengthChips minutes={minutes} error={problem ?? undefined} onChange={form.pickLength} />
  );
  if (!isNewLook) {
    return (
      <>
        {date}
        <PickerField
          value={shownAt}
          onPick={form.pickTime}
          label={t("ownerJob.edit.startTime")}
          text={view.startTime}
          mode="time"
          error={view.startTimeProblem}
        />
        {chips}
      </>
    );
  }
  return (
    <>
      <GroupCard title={t("newJob.when.ask")}>
        {date}
        <PillRow
          label={t("ownerJob.edit.starts")}
          text={view.startTime}
          error={view.startTimeProblem}
          onPress={() => setPickingHour(true)}
        />
        <PillRow
          label={t("ownerJob.edit.takes")}
          text={lengthText(minutes)}
          isOpen={isChoosing || problem !== null}
          onPress={() => setChoosing(!isChoosing)}
        />
      </GroupCard>
      {isChoosing || problem ? chips : null}
      {isPickingHour ? (
        <HourSheet
          job={job}
          timeZone={timeZone}
          at={view.at}
          minutes={minutes}
          onPick={form.pickTime}
          onClose={() => setPickingHour(false)}
        />
      ) : null}
    </>
  );
}
