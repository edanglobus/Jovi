// Checks a job's custom field values against its job type's fields (F1: a required custom field
// blocks sending). Paths match the request body, so the screen marks the field in place.
import type { CustomFields, FieldDefinition, FieldProblem } from "@jovi/shared";

export type { FieldProblem };

function valueProblem(field: FieldDefinition, value: string | number | boolean): string | null {
  switch (field.type) {
    case "text":
      return typeof value === "string" ? null : "Must be text";
    case "number":
      return typeof value === "number" ? null : "Must be a number";
    case "boolean":
      return typeof value === "boolean" ? null : "Must be yes or no";
    case "select":
      return typeof value === "string" && field.options?.includes(value)
        ? null
        : `Pick one of: ${field.options?.join(", ")}`;
  }
}

/** A blank optional value is the same as leaving the field out. */
export const withoutBlanks = (values: CustomFields): CustomFields =>
  Object.fromEntries(
    Object.entries(values).filter(([, value]) => typeof value !== "string" || value.trim() !== ""),
  );

const isBlank = (value: unknown) =>
  value === undefined || (typeof value === "string" && value.trim() === "");

/** Every problem with the values, in field order then unknown keys. Empty means valid. */
export function customFieldProblems(
  fields: readonly FieldDefinition[],
  values: CustomFields,
): FieldProblem[] {
  const problems: FieldProblem[] = [];
  for (const field of fields) {
    const value = values[field.key];
    const path = `customFields.${field.key}`;
    if (isBlank(value)) {
      if (field.required) problems.push({ path, message: "Required" });
      continue;
    }
    const message = valueProblem(field, value as string | number | boolean);
    if (message) problems.push({ path, message });
  }
  const known = new Set(fields.map((field) => field.key));
  for (const key of Object.keys(values)) {
    if (!known.has(key)) {
      problems.push({ path: `customFields.${key}`, message: "This job type has no such field" });
    }
  }
  return problems;
}
