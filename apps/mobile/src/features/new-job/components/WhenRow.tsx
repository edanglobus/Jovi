// When: Now, a time later today, or a day and a time, in the business time zone (../when.ts). Both later
// choices open the phone's own picker, and When changes only once a time is picked.
import { type When, whenChoices } from "@jovi/shared";
import { Button, FormNote, GroupCard, ListRow, Segmented, space } from "@jovi/ui";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { type TextKey, t } from "../../../i18n";
import type { NewJobDraft } from "../form";
import type { NewJobForm } from "../hooks/use-new-job";
import { canOpenPicker, deviceTimeZone, type LaterWhen, whenNote, whenRowText } from "../when";
import { useTimePicker } from "./TimePicker";

type Fields = Pick<NewJobForm, "errors" | "pickNow" | "pickTime"> & {
  zone: NewJobForm["zone"] & { needsBusiness?: boolean };
};

export function WhenRow({
  form,
  draft,
  changeLabel = "newJob.changeTime",
}: {
  form: Fields;
  draft: NewJobDraft;
  changeLabel?: TextKey;
}) {
  const { zone, errors } = form;
  const { when, scheduledAt } = draft;
  const [wasBlocked, setWasBlocked] = useState(false);
  const picker = useTimePicker(form.pickTime);
  const open = (next: LaterWhen) => {
    setWasBlocked(!canOpenPicker(zone.timeZone));
    if (canOpenPicker(zone.timeZone)) picker.open(draft, { when: next, timeZone: zone.timeZone });
  };
  const pick = (next: When) => (next === "now" ? form.pickNow() : open(next));
  const isLater = when !== "now" && scheduledAt !== null;
  const note = wasBlocked || isLater ? whenNote(zone) : null;
  return (
    <GroupCard>
      <View style={styles.row}>
        <Segmented
          field
          label={t("newJob.when")}
          options={whenChoices.map((value) => ({ value, label: t(`newJob.when.${value}`) }))}
          value={when}
          onValueChange={pick}
        />
        {note ? <FormNote announce>{note}</FormNote> : null}
        {note && zone.failed ? (
          <Button variant="secondary" size="sm" style={styles.start} onPress={zone.readAgain}>
            {t("newJob.retry")}
          </Button>
        ) : null}
        {errors.scheduledAt ? <FormNote tone="error">{errors.scheduledAt}</FormNote> : null}
        {picker.element}
      </View>
      {isLater ? (
        <ListRow
          icon="clock"
          title={whenRowText(scheduledAt, {
            // Add a job with its pick gone: the time is still the one picked for that business.
            businessTimeZone: zone.timeZone ?? draft.pickedZone ?? undefined,
            deviceTimeZone: deviceTimeZone(),
          })}
          end={
            <Button variant="tertiary" size="sm" onPress={() => open(when)}>
              {t(changeLabel)}
            </Button>
          }
        />
      ) : null}
    </GroupCard>
  );
}

const styles = StyleSheet.create({
  row: { gap: space.sm, paddingHorizontal: space.lg, paddingVertical: space.md },
  start: { alignSelf: "flex-start" },
});
