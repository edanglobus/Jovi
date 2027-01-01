// "When does it start?" (design/v4/servlex-look picture 09): the day's 24 hours with who is free at each one, and
// any other time with the phone's own picker. Who is free is only shown: an hour with nobody can be picked too.
import { businessClock, freeHours, type JobDetail } from "@jovi/shared";
import { AnswerTiles, Button, GroupCard, ListRow, PageSection, TextLink } from "@jovi/ui";
import { useState } from "react";
import { t } from "../../../i18n";
import { pickerDate, scheduledAtFromPick } from "../../job-time";
import { timeText } from "../../job-words";
import { usePhonePicker } from "../../picker-field";
import { BottomSheet } from "../../shell";
import { useDayCalendar } from "../hooks/use-day-calendar";
import { hourSheetLine, whoIsFree } from "../hour-words";

type Props = {
  job: JobDetail;
  timeZone: string;
  /** The job's time so far, UTC. */
  at: string;
  minutes: number;
  onPick: (picked: Date) => void;
  onClose: () => void;
};

export function HourSheet({ job, timeZone, at, minutes, onPick, onClose }: Props) {
  const [picked, setPicked] = useState(at);
  // The day stays while an hour is picked; its own row changes it.
  const { day } = businessClock(new Date(at), timeZone);
  const { calendar, timeOff } = useDayCalendar(job.businessId, day);
  const now = new Date();
  const shown = pickerDate(businessClock(new Date(picked), timeZone));
  const other = usePhonePicker({
    mode: "time",
    step: 1,
    value: shown,
    onPick: (time) => setPicked(scheduledAtFromPick(time, timeZone)),
  });
  // The saved time may have passed: then it can only stay.
  const isKept = picked === at && Date.parse(at) <= now.getTime();
  const parts = freeHours(calendar, { day, timeZone, minutes, jobId: job.id, now, timeOff });
  return (
    <BottomSheet
      title={t("ownerJob.hours.title")}
      line={hourSheetLine(day, calendar)}
      closeLabel={t("ownerJob.edit.cancel")}
      onClose={onClose}
      footer={
        <Button
          onPress={() => {
            if (!isKept) onPick(shown);
            onClose();
          }}
        >
          {t(isKept ? "ownerJob.hours.keep" : "ownerJob.hours.start", {
            time: timeText(picked, timeZone),
          })}
        </Button>
      }
    >
      {parts.map(({ id, hours }) => (
        <PageSection key={id} title={t(`ownerJob.hours.${id}`)}>
          <AnswerTiles
            label={t(`ownerJob.hours.${id}`)}
            inThrees
            picked={picked}
            onAnswer={setPicked}
            answers={hours.map((hour) => ({
              id: hour.at,
              label: timeText(hour.at, timeZone),
              ...whoIsFree(hour, calendar?.techs.length ?? 0),
            }))}
          />
        </PageSection>
      ))}
      <GroupCard>
        <ListRow
          title={t("ownerJob.hours.other")}
          line={t("ownerJob.hours.toTheMinute")}
          end={<TextLink onPress={other.open}>{t("ownerJob.hours.set")}</TextLink>}
        />
      </GroupCard>
      {other.element}
    </BottomSheet>
  );
}
