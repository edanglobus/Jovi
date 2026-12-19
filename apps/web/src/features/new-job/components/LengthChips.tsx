// Length in the Job card (B272, design 212:10536): chips that start from the job type, and
// Other with a minutes box. Rules live in ../form.ts (lengthChips, draftLength).
import type { JobType } from "@jovi/shared";
import { useState } from "react";
import { t } from "../../../i18n";
import { draftLength, lengthChips, type NewJobDraft } from "../form";
import { ChipGroup, TextInput } from "./Fields";

const OTHER = "other";

/** Whole minutes as typed; anything else is 0, so the form shows the problem on Create job. */
const minutesOf = (typed: string) => (/^\d+$/.test(typed.trim()) ? Number(typed.trim()) : 0);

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
  // Other stays open after a click, even while the typed length equals a chip.
  const [otherClicked, setOtherClicked] = useState(false);
  const [typed, setTyped] = useState("");
  const otherOpen = otherClicked || onOther;
  const shown = String(draftLength(draft, jobType));

  const pick = (id: string) => {
    if (id === OTHER) {
      setOtherClicked(true);
      setTyped(shown);
      return;
    }
    setOtherClicked(false);
    onChange(Number(id));
  };

  return (
    <ChipGroup
      field="durationMinutes"
      legend={t("newJob.length.title")}
      choices={chips.map((chip) => ({
        id: chip.minutes === null ? OTHER : String(chip.minutes),
        label: chip.label,
        selected: otherOpen ? chip.minutes === null : chip.selected,
      }))}
      onPick={pick}
      error={error}
    >
      {otherOpen ? (
        <TextInput
          name="durationMinutes"
          label={t("newJob.length.otherField")}
          inputMode="numeric"
          value={otherClicked ? typed : shown}
          onChange={(value) => {
            setOtherClicked(true);
            setTyped(value);
            onChange(minutesOf(value));
          }}
        />
      ) : null}
    </ChipGroup>
  );
}
