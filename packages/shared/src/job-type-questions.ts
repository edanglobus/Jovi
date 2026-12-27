// The questions a job type asks on New job, as the owner types them in both apps (B751). They are its
// custom fields. It answers codes, as `job-type-rules.ts` does; the API checks it all again.
// Spec: agent-os/specs/2026-12-26-2000-job-type-questions
import { FIELD_LABEL_MAX, type FieldInput, MAX_JOB_TYPE_FIELDS } from "./contract/jobs";
import { oneLine } from "./control-characters";
import type { FieldDefinition } from "./trade-packs";

/** The kinds an owner can pick; a "select" one is only kept. */
export const answerKinds = ["text", "number", "boolean"] as const;
export type AnswerKind = (typeof answerKinds)[number];

export type TypedQuestion = Omit<FieldDefinition, "key"> & {
  /** For the list on the screen only. */
  id: string;
  /** None until the API made one. */
  key?: string;
};

export type QuestionLineCode = "questionMissing" | "questionTooLong" | "questionTwice";
/** By question id. */
export type QuestionLines = Readonly<Record<string, QuestionLineCode>>;

export const questionsOf = (fields: readonly FieldDefinition[]): TypedQuestion[] =>
  fields.map((field) => ({ ...field, id: field.key }));

export const canAddQuestion = (questions: readonly TypedQuestion[]): boolean =>
  questions.length < MAX_JOB_TYPE_FIELDS;

/** `id` is new; a new question is optional, so it never stops a job by itself. */
export const withNewQuestion = (
  questions: readonly TypedQuestion[],
  id: string,
): TypedQuestion[] =>
  canAddQuestion(questions)
    ? [...questions, { id, label: "", type: "text", required: false }]
    : [...questions];

export const withQuestion = (
  questions: readonly TypedQuestion[],
  id: string,
  change: { label?: string; type?: AnswerKind; required?: boolean },
): TypedQuestion[] =>
  questions.map((one) => {
    if (one.id !== id) return one;
    const { options, ...rest } = { ...one, ...change };
    return rest.type === "select" && options ? { ...rest, options } : rest;
  });

export const withoutQuestion = (questions: readonly TypedQuestion[], id: string): TypedQuestion[] =>
  questions.filter((one) => one.id !== id);

/** What is wrong, by question id. Empty means send. */
export function questionLines(questions: readonly TypedQuestion[]): QuestionLines {
  const lines: Record<string, QuestionLineCode> = {};
  const seen = new Set<string>();
  for (const { id, label } of questions) {
    const words = oneLine(label);
    if (words === "") lines[id] = "questionMissing";
    else if (words.length > FIELD_LABEL_MAX) lines[id] = "questionTooLong";
    else if (seen.has(words.toLowerCase())) lines[id] = "questionTwice";
    seen.add(words.toLowerCase());
  }
  return lines;
}

export const fieldInputsOf = (questions: readonly TypedQuestion[]): FieldInput[] =>
  questions.map(({ id: _, ...question }) => ({ ...question, label: oneLine(question.label) }));

/** A question with no key yet is the saved one with its words: an earlier try may have made it. */
export const isSameFields = (
  sent: readonly FieldInput[],
  saved: readonly FieldDefinition[],
): boolean =>
  sent.length === saved.length &&
  sent.every((one, at) => {
    const other = saved[at];
    return (
      other !== undefined &&
      (one.key === undefined || one.key === other.key) &&
      one.label === oneLine(other.label) &&
      one.type === other.type &&
      one.required === other.required &&
      JSON.stringify(one.options) === JSON.stringify(other.options)
    );
  });
