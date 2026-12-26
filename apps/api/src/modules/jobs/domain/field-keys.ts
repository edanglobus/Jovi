// Gives each new question of a job type a key made from its words (B751). A job's answers are kept by
// key, so a saved question keeps the one it has.
// Spec: agent-os/specs/2026-12-26-2000-job-type-questions
import type { FieldDefinition, FieldInput } from "@jovi/shared";

/** Room for `_2` within the longest key the API takes back (60). */
const BASE_MAX = 50;

const baseOf = (label: string): string => {
  const words = label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  // A question in another script has no letters a key may have, and every object has a "constructor".
  const isKey = /^[a-z]/.test(words) && words !== "constructor";
  return (isKey ? words : `question_${words}`).slice(0, BASE_MAX).replace(/_+$/, "");
};

export function withFieldKeys(fields: readonly FieldInput[]): FieldDefinition[] {
  const used = new Set(fields.flatMap(({ key }) => key ?? []));
  const freeKey = (label: string): string => {
    const base = baseOf(label);
    let key = base;
    for (let n = 2; used.has(key); n++) key = `${base}_${n}`;
    used.add(key);
    return key;
  };
  return fields.map(({ key, ...field }) => ({ key: key ?? freeKey(field.label), ...field }));
}
