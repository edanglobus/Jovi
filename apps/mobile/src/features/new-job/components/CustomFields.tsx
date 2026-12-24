// The picked job type's fields (F1), built from their definitions: a new job type needs no code.
import type { FieldDefinition } from "@jovi/shared";
import type { NewJobDraft } from "../form";
import type { NewJobForm } from "../hooks/use-new-job";
import { CustomFieldInput } from "./CustomFieldInput";

export function CustomFields({
  form,
  draft,
  fields,
}: {
  form: Pick<NewJobForm, "errors" | "setCustomField">;
  draft: NewJobDraft;
  fields: readonly FieldDefinition[];
}) {
  return fields.map((field) => (
    <CustomFieldInput
      key={field.key}
      field={field}
      value={draft.customFields[field.key]}
      error={form.errors[`customFields.${field.key}`]}
      onChange={(value) => form.setCustomField(field.key, value)}
    />
  ));
}
