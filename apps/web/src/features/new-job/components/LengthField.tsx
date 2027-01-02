// Length in New job: one list that starts from the job type, and a minutes box under Other.
import { Input, Select } from "@jovi/ui/web";
import { useState } from "react";
import { t } from "../../../i18n";
import { lengthOptions } from "../form";
import { minutesOf } from "./LengthChips";

const OTHER = "other";

export function LengthField({
  label = t("newJob.length.title"),
  minutes,
  error,
  onChange,
}: {
  label?: string;
  /** The shown length: the one picked, else the job type's. */
  minutes: number;
  error: string | undefined;
  onChange: (minutes: number) => void;
}) {
  // What is typed under Other; null: a length from the list. 0 is a draft's unreadable minutes.
  const [typed, setTyped] = useState<string | null>(minutes > 0 ? null : "");
  const problem = { error, errorPath: "durationMinutes" };
  const isOther = typed !== null;
  return (
    <div data-field="durationMinutes" style={{ display: "grid", gap: "var(--space-sm)" }}>
      <Select
        name="length"
        label={label}
        hint={t("newJob.length.hint")}
        options={[
          // While Other is open its own minutes are in the box, not in the list.
          ...lengthOptions(isOther ? 0 : minutes).map((one) => ({
            value: String(one.minutes),
            label: one.label,
          })),
          { value: OTHER, label: t("newJob.length.other") },
        ]}
        value={isOther ? OTHER : String(minutes)}
        onChange={({ target }) => {
          if (target.value === OTHER) return setTyped(String(minutes));
          setTyped(null);
          onChange(Number(target.value));
        }}
        {...(isOther ? {} : problem)}
      />
      {isOther ? (
        <Input
          name="durationMinutes"
          inputMode="numeric"
          autoComplete="off"
          label={t("newJob.length.otherField")}
          value={typed}
          onChange={(event) => {
            setTyped(event.target.value);
            onChange(minutesOf(event.target.value));
          }}
          {...problem}
        />
      ) : null}
    </div>
  );
}
