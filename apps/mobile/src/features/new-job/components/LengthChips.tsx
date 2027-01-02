// Length under the job type (design N.1, `209:8351`; Edit job E.1, B273): chips that start from
// the job type, and Other with a minutes field. Rules live in features/job-time (lengthChipsFor).
import { ChoiceChips, FormNote, Input, space } from "@jovi/ui";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { t } from "../../../i18n";
import { lengthChipsFor } from "../../job-time";

const OTHER = "other";

export function LengthChips({
  minutes,
  error,
  onChange,
  isInSheet = false,
}: {
  /** The shown length: the one picked, else the job type's. */
  minutes: number;
  error: string | undefined;
  onChange: (minutes: number | null) => void;
  /** Under a row that has its name already. */
  isInSheet?: boolean;
}) {
  const chips = lengthChipsFor(minutes);
  const onOther = chips.some((chip) => chip.minutes === null && chip.selected);
  // Other stays open after a tap, even while the typed length equals a chip.
  const [otherTapped, setOtherTapped] = useState(false);
  const [typed, setTyped] = useState("");
  const otherOpen = otherTapped || onOther;
  const picked = otherOpen ? OTHER : String(chips.find((chip) => chip.selected)?.minutes ?? OTHER);

  const pick = (value: string | null) => {
    // A tap on the picked chip keeps it: a job always has a length.
    if (value === null) return;
    if (value === OTHER) {
      setOtherTapped(true);
      setTyped(String(minutes));
      return;
    }
    setOtherTapped(false);
    onChange(Number(value));
  };

  return (
    <View style={styles.wrap}>
      <ChoiceChips
        label={t("newJob.length.title")}
        hideLabel={isInSheet}
        choices={chips.map((chip) => ({
          value: chip.minutes === null ? OTHER : String(chip.minutes),
          label: chip.label,
        }))}
        picked={picked}
        onPick={pick}
      />
      {otherOpen ? (
        <Input
          isCard
          label={t("newJob.length.otherField")}
          value={otherTapped ? typed : String(minutes)}
          onChangeText={(value) => {
            setOtherTapped(true);
            setTyped(value);
            // Not whole minutes: 0, so the form shows the problem on Next.
            onChange(/^\d+$/.test(value.trim()) ? Number(value.trim()) : 0);
          }}
          keyboardType="number-pad"
          error={error}
          ltr
        />
      ) : null}
      {error && !otherOpen ? <FormNote tone="error">{error}</FormNote> : null}
      {isInSheet ? null : <FormNote>{t("newJob.length.helper")}</FormNote>}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.sm },
});
