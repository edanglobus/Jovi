// A job type's custom fields, built from their definitions (product spec F1: a new job type needs
// no code). Text, number, yes/no or a list of options.
import {
  type FieldDefinition as Field,
  optionalFields,
  requiredFields,
  type TypedFields,
} from "@jovi/shared";
import { ChoiceChips, DrawerPair, Input, Select } from "@jovi/ui/web";
import { t } from "../../../i18n";
import type { NewJobForm } from "../hooks/use-new-job";

function CustomField({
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
  const common = { label: field.label, error, errorPath: name };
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

/** The picked type's required fields, or its optional ones. */
export function CustomFields({ form, required }: { form: NewJobForm; required: boolean }) {
  const { draft, errors, jobType } = form;
  return (
    <FieldInputs
      fields={required ? requiredFields(jobType) : optionalFields(jobType)}
      values={draft.customFields}
      errors={errors}
      onChange={form.setCustomField}
    />
  );
}
