// One custom field of the picked job type (F1): text, number, yes/no or a pick from options.
import type { FieldDefinition } from "@jovi/shared";
import { TextField } from "@jovi/ui";
import { t } from "../../../i18n";
import { ChoiceChips } from "./ChoiceChips";

export function CustomFieldInput({
  field,
  value,
  error,
  onChange,
}: {
  field: FieldDefinition;
  value: string | boolean | undefined;
  error: string | undefined;
  onChange: (value: string | boolean) => void;
}) {
  if (field.type === "boolean") {
    const choices = [
      { value: "yes", label: t("newJob.yes") },
      { value: "no", label: t("newJob.no") },
    ] as const;
    const picked = value === true ? "yes" : value === false ? "no" : null;
    return (
      <ChoiceChips
        label={field.label}
        choices={choices}
        picked={picked}
        onPick={(choice) => onChange(choice === null ? "" : choice === "yes")}
        error={error}
      />
    );
  }
  if (field.type === "select") {
    const choices = (field.options ?? []).map((option) => ({ value: option, label: option }));
    return (
      <ChoiceChips
        label={field.label}
        choices={choices}
        picked={typeof value === "string" && value !== "" ? value : null}
        onPick={(choice) => onChange(choice ?? "")}
        error={error}
      />
    );
  }
  return (
    <TextField
      label={field.label}
      value={typeof value === "string" ? value : ""}
      onChangeText={onChange}
      keyboardType={field.type === "number" ? "number-pad" : "default"}
      error={error ?? null}
    />
  );
}
