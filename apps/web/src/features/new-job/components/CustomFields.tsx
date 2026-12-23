// A job type's custom fields, built from their definitions (product spec F1: a new job type needs
// no code). Text, number, yes/no or a list of options.
import type { JobType } from "@jovi/shared";
import { ChoiceChips, DrawerPair, Input, Select } from "@jovi/ui/web";
import { t } from "../../../i18n";
import type { NewJobForm } from "../hooks/use-new-job";

type Field = JobType["fields"][number];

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

/** The picked type's required fields, or its optional ones; two in a line. Nothing when it has none. */
export function CustomFields({ form, required }: { form: NewJobForm; required: boolean }) {
  const { draft, errors, jobType } = form;
  const fields = (jobType?.fields ?? []).filter((field) => field.required === required);
  const inputs = fields.map((field) => (
    <CustomField
      key={field.key}
      field={field}
      value={draft.customFields[field.key]}
      error={errors[`customFields.${field.key}`]}
      onChange={(value) => form.setCustomField(field.key, value)}
    />
  ));
  if (inputs.length === 0) return null;
  return inputs.length === 1 ? inputs : <DrawerPair>{inputs}</DrawerPair>;
}
