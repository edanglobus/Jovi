// A job type's custom fields, built from their definitions (product spec F1: a new job type needs
// no code). Text, number, yes/no or a list of options.
import type { FieldDefinition as Field, TypedFields } from "@jovi/shared";
import { ChoiceChips, DrawerPair, Input, Select } from "@jovi/ui/web";
import { t } from "../../../i18n";
import type { NewJobForm } from "../hooks/use-new-job";

function CustomField({
  field,
  value,
  error,
  onChange,
  isRow = false,
}: {
  field: Field;
  value: string | boolean | undefined;
  error: string | undefined;
  onChange: (value: string | boolean) => void;
  /** In a card: "Optional" stands in the empty field, not in its name. */
  isRow?: boolean;
}) {
  const name = `customFields.${field.key}`;
  const label =
    field.required || (isRow && field.type !== "boolean")
      ? field.label
      : t("newJob.optionalField", { label: field.label });
  const common = { label, error, errorPath: name };
  const typed = typeof value === "string" ? value : "";
  if (field.type === "boolean") {
    return (
      <ChoiceChips
        {...common}
        choices={[
          { value: "yes", label: t("newJob.yes") },
          { value: "no", label: t("newJob.no") },
        ]}
        picked={value === true ? "yes" : value === false ? "no" : null}
        onPick={(picked) => onChange(picked === null ? "" : picked === "yes")}
      />
    );
  }
  if (field.type === "select") {
    return (
      <Select
        {...common}
        name={name}
        options={["", ...(field.options ?? [])].map((option) => ({ value: option, label: option }))}
        value={typed}
        onChange={(event) => onChange(event.target.value)}
      />
    );
  }
  return (
    <Input
      {...common}
      name={name}
      autoComplete="off"
      {...(isRow && !field.required && { placeholder: t("newJob.optional") })}
      inputMode={field.type === "number" ? "decimal" : "text"}
      value={typed}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}

/** Fields of a job type, two in a line; Edit job shows them too (B622). Nothing when there are none. */
export function FieldInputs({
  fields,
  values,
  errors,
  onChange,
}: {
  fields: readonly Field[];
  values: TypedFields;
  /** By request path, as "customFields.what". */
  errors: Readonly<Record<string, string | undefined>>;
  onChange: (key: string, value: string | boolean) => void;
}) {
  const inputs = fields.map((field) => (
    <CustomField
      key={field.key}
      field={field}
      value={values[field.key]}
      error={errors[`customFields.${field.key}`]}
      onChange={(value) => onChange(field.key, value)}
    />
  ));
  if (inputs.length === 0) return null;
  return inputs.length === 1 ? inputs : <DrawerPair>{inputs}</DrawerPair>;
}

/** The same as rows of the form's card (B956). */
export const QuestionRows = ({ form }: { form: NewJobForm }) =>
  (form.jobType?.fields ?? []).map((field) => (
    <div
      key={field.key}
      style={field.type === "boolean" ? { padding: "var(--space-md) var(--space-lg)" } : undefined}
    >
      <CustomField
        field={field}
        value={form.draft.customFields[field.key]}
        error={form.errors[`customFields.${field.key}`]}
        onChange={(value) => form.setCustomField(field.key, value)}
        isRow
      />
    </div>
  ));
