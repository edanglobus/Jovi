// A job type's custom field, built from its definition (product spec F1: a new job type needs
// no code). Text, number, yes/no or a list of options.
import type { JobType } from "@jovi/shared";
import { t } from "../../../i18n";
import { ChipGroup, Problem, TextInput } from "./Fields";
import { inputStyle, labelText } from "./looks";

type Field = JobType["fields"][number];

export function CustomFieldInput({
  field,
  value,
  error,
  onChange,
}: {
  field: Field;
  value: string | boolean | undefined;
  error: string | undefined;
  onChange: (value: string | boolean) => void;
}) {
  const name = `customFields.${field.key}`;
  if (field.type === "boolean") {
    return (
      <ChipGroup
        path={name}
        legend={field.label}
        choices={[
          { id: "yes", label: t("newJob.yes"), selected: value === true },
          { id: "no", label: t("newJob.no"), selected: value === false },
        ]}
        onPick={(id) => onChange(id === "yes")}
        error={error}
      />
    );
  }
  if (field.type === "select") {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-xs)" }}>
        <label style={{ display: "flex", flexDirection: "column", gap: "var(--space-xs)" }}>
          <span style={labelText}>{field.label}</span>
          <select
            name={name}
            value={typeof value === "string" ? value : ""}
            onChange={(event) => onChange(event.target.value)}
            style={inputStyle(Boolean(error))}
          >
            <option value="" />
            {field.options?.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </label>
        <Problem path={name} message={error} />
      </div>
    );
  }
  return (
    <TextInput
      name={name}
      label={field.label}
      inputMode={field.type === "number" ? "decimal" : "text"}
      value={typeof value === "string" ? value : ""}
      error={error}
      onChange={onChange}
    />
  );
}
