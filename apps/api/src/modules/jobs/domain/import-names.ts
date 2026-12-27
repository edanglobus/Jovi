// Matches the techs and job types a file names to the ones of the business.
// Spec: agent-os/specs/2026-12-27-0930-import-past-jobs
import type { ImportChoices, ImportPicture } from "@jovi/shared";
import type { PastJob } from "./import-rows";
import { sameWord } from "./import-values";

export interface Named {
  id: string;
  name: string;
}

/** Where a job goes when the file has no kind of job for it. */
export const NO_TYPE_NAME = "Past job";
const MAX_TYPE_NAME = 60;

const only = <T>(found: readonly T[]): T | undefined => (found.length === 1 ? found[0] : undefined);

/** The whole name, or the first name when one person has it. */
const memberFor = (name: string, team: readonly Named[]) =>
  only(team.filter((one) => sameWord(one.name) === sameWord(name))) ??
  only(team.filter((one) => sameWord(one.name.split(/\s+/)[0] ?? "") === sameWord(name)));

/** The same words, or one name inside the other: "Car key" and "Car key made". */
const typeFor = (name: string, types: readonly Named[]) => {
  const word = sameWord(name);
  if (word === "") return types.find((one) => sameWord(one.name) === sameWord(NO_TYPE_NAME));
  return (
    types.find((one) => sameWord(one.name) === word) ??
    (word.length < 4
      ? undefined
      : only(
          types.filter((one) => {
            const ours = sameWord(one.name);
            return ours.startsWith(word) || (ours.length >= 4 && word.startsWith(ours));
          }),
        ))
  );
};

const newTypeName = (name: string) => {
  const clean = [...(name || NO_TYPE_NAME)].slice(0, MAX_TYPE_NAME).join("").trim();
  return clean.charAt(0).toUpperCase() + clean.slice(1);
};

/** Names that are the same but for case and marks are one; the first way it is written shows. */
function counted(names: readonly string[]) {
  const found = new Map<string, { name: string; jobs: number }>();
  for (const name of names) {
    const one = found.get(sameWord(name));
    if (one) one.jobs++;
    else found.set(sameWord(name), { name, jobs: 1 });
  }
  return [...found.values()].sort((a, b) => b.jobs - a.jobs || a.name.localeCompare(b.name));
}

export function matchNames(
  jobs: readonly PastJob[],
  business: { team: readonly Named[]; jobTypes: readonly Named[] },
  choices: ImportChoices,
): Pick<ImportPicture, "techs" | "jobTypes"> {
  const chosenOf = <T extends { name: string }>(all: readonly T[] = []) => {
    const byName = new Map(all.map((one) => [sameWord(one.name), one]));
    return (name: string) => byName.get(sameWord(name));
  };
  const chosenTech = chosenOf(choices.techs);
  const chosenType = chosenOf(choices.jobTypes);
  const live = <T extends string | null>(id: T, of: readonly Named[]) =>
    of.some((one) => one.id === id) ? id : null;
  return {
    techs: counted(jobs.flatMap((job) => (job.tech === "" ? [] : [job.tech]))).map((one) => {
      const chosen = chosenTech(one.name);
      const techId = chosen
        ? live(chosen.techId, business.team)
        : (memberFor(one.name, business.team)?.id ?? null);
      return { ...one, techId };
    }),
    jobTypes: counted(jobs.map((job) => job.jobType)).map((one) => {
      const chosen = chosenType(one.name);
      const jobTypeId = chosen
        ? live(chosen.jobTypeId, business.jobTypes)
        : (typeFor(one.name, business.jobTypes)?.id ?? null);
      return { ...one, jobTypeId, newName: newTypeName(one.name) };
    }),
  };
}
