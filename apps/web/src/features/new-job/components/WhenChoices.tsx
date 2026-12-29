// When in the new look (B908): the usual times as one press each; Other time asks a day and a time.
import { ChoiceChips, DrawerPair } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { DayField, TimeField } from "../../ui";
import type { NewJobForm } from "../hooks/use-new-job";
import type { WhenAsked } from "../hooks/use-when-asked";
import type { DayTime } from "../when";

type Props = { form: NewJobForm; when: WhenAsked };

const zoneNote = {
  known: undefined,
  loading: "newJob.zoneLoading",
  failed: "newJob.zoneFailed",
} as const;

/** Say what is missing under the field that misses it. */
function problemsOf({ errors, draft }: NewJobForm, { day, minute }: DayTime) {
  if (errors.scheduledAt === undefined) return {};
  if (draft.scheduledAt !== null) return { time: errors.scheduledAt };
  return {
    ...(day === "" && { day: t("time.pickDay") }),
    ...(minute === null && { time: t("time.pickTime") }),
  };
}

function OtherTime({ form, when }: Props) {
  const { timeZone, zone } = form.zone;
  const { shown } = when;
  const note = zoneNote[zone];
  const problem = problemsOf(form, shown);
  return (
    <DrawerPair>
      <DayField
        name="day"
        label={t("newJob.when.day")}
        timeZone={timeZone}
        day={shown.day}
        onPick={(day) => when.pickTime({ ...shown, day })}
        hint={note && t(note)}
        error={problem.day}
      />
      <TimeField
        name="time"
        label={t("newJob.when.time")}
        timeZone={timeZone}
        day={shown.day}
        minute={shown.minute}
        onPick={(minute) => when.pickTime({ ...shown, minute })}
        error={problem.time}
      />
    </DrawerPair>
  );
}

export function WhenChoices({ form, when }: Props) {
  // A time that passed while the form was open is said by the choice itself.
  const passed = when.isOther ? undefined : form.errors.scheduledAt;
  return (
    <div data-field="when" style={{ display: "grid", gap: "var(--space-md)" }}>
      <ChoiceChips
        label={t("newJob.when.ask")}
        choices={when.choices.map(({ value, label }) => ({ value, label }))}
        picked={when.picked}
        onPick={when.pick}
        error={passed}
        errorPath="scheduledAt"
      />
      {when.isOther ? <OtherTime form={form} when={when} /> : null}
    </div>
  );
}
