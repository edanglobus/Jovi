// The days off on a tech's page (B624): the list, and a first and a last day to add. Saved at once.
import type { TeamMember, TimeOff } from "@jovi/shared";
import { offDayText } from "@jovi/shared";
import { Button, Card, FormNote, GroupCard, ListRow, space } from "@jovi/ui";
import { StyleSheet, View } from "react-native";
import { t } from "../../../i18n";
import { pickerDate } from "../../job-time";
import { PickerField } from "../../picker-field";
import { ReadNote } from "../../shell";
import { daysOffText } from "../../time-off";
import type { DaysOffForm } from "../hooks/use-tech";
import type { TimeOffRead } from "../hooks/use-time-off";
import { firstName } from "../invite-view";
import { memberName } from "../team";

type Props = {
  member: TeamMember;
  read: TimeOffRead & { today: string | null };
  /** The page's, so its Save knows that days are being added. */
  edit: DaysOffForm;
};

export function DaysOff({ member, read, edit }: Props) {
  const { timeOff, today } = read;
  if (!read.canRead) return null;
  const mine = timeOff?.filter(({ userId }) => userId === member.userId);
  if (mine) {
    return <Listed days={mine} edit={edit} today={today} name={firstName(memberName(member))} />;
  }
  if (!read.isFailed) {
    return <GroupCard title={t("team.daysOff")} note={t("team.daysOff.loading")} />;
  }
  return (
    <ReadNote
      isError
      text={t("team.daysOff.loadFailed")}
      retry={{ label: t("team.retry"), onPress: read.readAgain }}
    />
  );
}

type ListedProps = { days: TimeOff[]; edit: DaysOffForm; today: string | null; name: string };

function Listed({ days, edit, today, name }: ListedProps) {
  const row = (one: TimeOff) => (
    <ListRow
      key={one.id}
      icon="calendar"
      title={daysOffText(one)}
      {...(today !== null && one.firstDay <= today && { line: t("team.daysOff.now") })}
      end={
        <Button
          variant="tertiary"
          size="sm"
          disabled={edit.isSending}
          aria-label={t("team.daysOff.removeSpoken", { days: daysOffText(one) })}
          onPress={() => edit.onRemove(one)}
        >
          {t("team.daysOff.remove")}
        </Button>
      }
    />
  );
  const form = today === null ? null : edit.form;
  return (
    <View style={styles.part}>
      <GroupCard
        title={t("team.daysOff")}
        action={
          form ? undefined : (
            <Button
              variant="tertiary"
              size="sm"
              icon="plus"
              aria-label={t("team.daysOff.addSpoken")}
              onPress={edit.onAdd}
            >
              {t("team.daysOff.add")}
            </Button>
          )
        }
        note={t(days.length > 0 ? "team.daysOff.note" : "team.daysOff.none", { name })}
      >
        {days.map(row)}
      </GroupCard>
      {edit.failed ? <FormNote tone="error">{edit.failed}</FormNote> : null}
      {form && today !== null ? <Fields form={form} edit={edit} today={today} /> : null}
    </View>
  );
}

const dateOf = (day: string) => pickerDate({ day, minute: 0 });
/** The picker's Date carries the day in the phone's own zone. */
const dayOf = (date: Date) =>
  [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part) => String(part).padStart(2, "0"))
    .join("-");

type FieldsProps = { form: NonNullable<DaysOffForm["form"]>; edit: DaysOffForm; today: string };

function Fields({ form, edit, today }: FieldsProps) {
  const field = (label: string, day: string, first: string, onPick: (day: string) => void) => (
    <PickerField
      label={label}
      text={offDayText(day)}
      mode="date"
      value={dateOf(day)}
      minimum={dateOf(first)}
      error={null}
      onPick={(date) => onPick(dayOf(date))}
    />
  );
  return (
    <Card>
      <View style={styles.part}>
        {field(t("team.daysOff.first"), form.firstDay, today, edit.onFirstDay)}
        {field(t("team.daysOff.last"), form.lastDay, form.firstDay, edit.onLastDay)}
        <View style={styles.actions}>
          <Button variant="tertiary" size="md" disabled={edit.isSending} onPress={edit.onCancel}>
            {t("team.invite.cancel")}
          </Button>
          <Button
            size="md"
            loading={edit.isSending}
            loadingLabel={t("working.saving")}
            onPress={edit.onSave}
          >
            {t("team.daysOff.save")}
          </Button>
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  part: { gap: space.md },
  actions: { flexDirection: "row", justifyContent: "flex-end", gap: space.sm },
});
