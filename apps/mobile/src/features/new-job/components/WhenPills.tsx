// When in the new look (B907, design/v4/servlex-look/1-smart-fields.webp): the usual times as one press each, and
// Other time, which opens the phone's own picker. Rules: ../when-choices.ts
import { pickedWhen, whenTimes } from "@jovi/shared";
import { Button, ChoiceChips, FormNote, space } from "@jovi/ui";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { t } from "../../../i18n";
import type { NewJobDraft } from "../form";
import type { NewJobForm } from "../hooks/use-new-job";
import { deviceTimeZone, whenNote, whenRowText } from "../when";
import { type WhenPick, whenChoices } from "../when-choices";
import { useTimePicker } from "./TimePicker";

type Fields = Pick<NewJobForm, "errors" | "pickNow" | "pickTime" | "edit"> & {
  zone: NewJobForm["zone"] & { needsBusiness?: boolean };
};

export function WhenPills({ form, draft }: { form: Fields; draft: NewJobDraft }) {
  const { zone, errors } = form;
  const { timeZone } = zone;
  const [wasBlocked, setWasBlocked] = useState(false);
  const picker = useTimePicker(form.pickTime);
  const now = new Date();
  const choices = whenChoices(draft, now, timeZone);
  const times = timeZone === undefined ? [] : whenTimes(draft, now, timeZone);
  const pick = (value: WhenPick | null) => {
    if (value === "now") return form.pickNow();
    const at = choices.find((one) => one.value === value)?.at;
    if (at) {
      // The zone it was picked in: Add a job keeps the clock time when the business changes.
      const picked = { when: "scheduled", scheduledAt: at, pickedZone: timeZone ?? null } as const;
      form.edit((current) => ({ ...current, ...picked }), ["scheduledAt"]);
    } else if (value === "other") {
      setWasBlocked(timeZone === undefined);
      if (timeZone !== undefined) picker.open(draft, { when: "scheduled", timeZone });
    }
  };
  const isLater = draft.when !== "now" && draft.scheduledAt !== null;
  const note = wasBlocked || isLater ? whenNote(zone) : null;
  const phoneZone = deviceTimeZone();
  // The pills are in the business's zone: said when the phone is in another.
  const isElsewhere = isLater && timeZone !== undefined && timeZone !== phoneZone;
  return (
    <View style={styles.part}>
      <ChoiceChips
        label={t("newJob.when.ask")}
        choices={choices}
        picked={pickedWhen(times, draft)}
        onPick={pick}
        error={errors.scheduledAt}
        oneLine
      />
      {isElsewhere && draft.scheduledAt ? (
        <FormNote>
          {whenRowText(draft.scheduledAt, {
            businessTimeZone: timeZone,
            deviceTimeZone: phoneZone,
          })}
        </FormNote>
      ) : null}
      {note ? <FormNote announce>{note}</FormNote> : null}
      {note && zone.failed ? (
        <Button variant="secondary" size="sm" style={styles.start} onPress={zone.readAgain}>
          {t("newJob.retry")}
        </Button>
      ) : null}
      {picker.element}
    </View>
  );
}

const styles = StyleSheet.create({
  part: { gap: space.sm },
  start: { alignSelf: "flex-start" },
});
