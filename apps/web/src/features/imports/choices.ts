// What the person changes, as the whole answer the API reads next. Each function gives new choices.
import type { ImportChoices, ImportKind, ImportPicture } from "@jovi/shared";

/** One column goes to one place, so the one that was there stays out. Notes can be many. */
export function withColumn(
  choices: ImportChoices,
  picture: ImportPicture,
  index: number,
  kind: ImportKind,
): ImportChoices {
  const now =
    choices.columns ?? picture.columns.map((one) => ({ index: one.index, kind: one.kind }));
  const others = now.map((one) =>
    one.kind === kind && kind !== "notes" ? { ...one, kind: "skip" as const } : one,
  );
  return {
    ...choices,
    columns: [...others.filter((one) => one.index !== index), { index, kind }],
  };
}

/** Sheets with other columns can't be read together: picking one leaves the rest. */
export function withSheet(choices: ImportChoices, picture: ImportPicture, name: string) {
  const sheet = picture.sheets.find((one) => one.name === name);
  const picked = picture.sheets.filter((one) => one.picked).map((one) => one.name);
  const next = !sheet?.sameColumns
    ? [name]
    : sheet.picked
      ? picked.filter((one) => one !== name)
      : [...picked, name];
  // Other columns, so what was matched before says nothing.
  const { columns: _, dateOrder: __, dateFromAbove: ___, ...rest } = choices;
  const kept = sheet?.sameColumns ? choices : rest;
  return next.length === 0 ? choices : { ...kept, sheets: next };
}

const replaced = <T extends { name: string }>(all: readonly T[], one: T) => [
  ...all.filter((other) => other.name !== one.name),
  one,
];

export const withTech = (
  choices: ImportChoices,
  name: string,
  techId: string | null,
): ImportChoices => ({ ...choices, techs: replaced(choices.techs ?? [], { name, techId }) });

export const withJobType = (
  choices: ImportChoices,
  name: string,
  jobTypeId: string | null,
): ImportChoices => ({
  ...choices,
  jobTypes: replaced(choices.jobTypes ?? [], { name, jobTypeId }),
});
