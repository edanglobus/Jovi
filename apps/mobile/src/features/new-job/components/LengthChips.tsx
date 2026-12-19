// Length under the job type (design N.1, `209:8351`): chips that start from the job type, and
// Other with a minutes field. Rules live in ../form.ts (lengthChips, draftLength).
import type { JobType } from "@jovi/shared";
import { ChoiceChips, colors, space, TextField, textStyles } from "@jovi/ui";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { t } from "../../../i18n";
import { draftLength, lengthChips, type NewJobDraft } from "../form";

const OTHER = "other";

export function LengthChips({
  draft,
  jobType,
  error,
  onChange,
}: {
  draft: NewJobDraft;
  jobType: JobType;
  error: string | undefined;
  onChange: (minutes: number | null) => void;
}) {
  const chips = lengthChips(draft, jobType);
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
      setTyped(String(draftLength(draft, jobType)));
      return;
    }
    setOtherTapped(false);
    onChange(Number(value));
  };

  return (
    <View style={styles.wrap}>
      <ChoiceChips
        label={t("newJob.length.title")}
        choices={chips.map((chip) => ({
          value: chip.minutes === null ? OTHER : String(chip.minutes),
          label: chip.label,
        }))}
        picked={picked}
        onPick={pick}
      />
      {otherOpen ? (
        <TextField
          label={t("newJob.length.otherField")}
          value={otherTapped ? typed : String(draftLength(draft, jobType))}
          onChangeText={(value) => {
            setOtherTapped(true);
            setTyped(value);
            // Not whole minutes: 0, so the form shows the problem on Next.
            onChange(/^\d+$/.test(value.trim()) ? Number(value.trim()) : 0);
          }}
          keyboardType="number-pad"
          error={error ?? null}
          ltr
        />
      ) : error ? (
        <Text style={styles.error}>{error}</Text>
      ) : null}
      <Text style={styles.helper}>{t("newJob.length.helper")}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.sm },
  helper: { ...textStyles.footnote, color: colors.inkMuted },
  error: { ...textStyles.footnote, color: colors.danger },
});
