// Who can get a job that waits for a tech (B377), moved from the web's job panel so the phone's
// "Who should take it?" asks the same techs. Display only: the API decides.
// Spec: agent-os/specs/2026-12-23-1046-who-should-take-it
import type { FreeTech, JobStatus } from "./contract/jobs";
import type { FieldProblem } from "./errors";

/** Not taken yet: it can still be assigned or offered. */
export const waitsForTech = (status: JobStatus): boolean =>
  status === "new" || status === "offered";

/** Free for the job's time, and not the one who holds it. */
export const isFreeTech = (tech: FreeTech): boolean => !tech.current && tech.overlapMinutes === 0;

/** Free techs first, else in the API's order. */
export const freeFirst = (techs: readonly FreeTech[]): FreeTech[] => [
  ...techs.filter(isFreeTech),
  ...techs.filter((tech) => !isFreeTech(tech)),
];

/** Who an offer to all free techs asks: not the caller, nor who declined, was refused or takes no offers. */
export function freeToOffer(
  techs: readonly FreeTech[],
  not: {
    callerId: string | null;
    declined: readonly string[];
    refused: readonly string[];
    /** Techs who take no offers; the web doesn't read them. */
    unavailable?: readonly string[];
  },
): string[] {
  const left = new Set([...not.declined, ...not.refused, ...(not.unavailable ?? [])]);
  return techs
    .filter((tech) => isFreeTech(tech) && tech.id !== not.callerId && !left.has(tech.id))
    .map((tech) => tech.id);
}

const TECH_PATH = /^techIds\.(\d+)$/;

/** The sent ids at the paths `techIds.<n>` of a 400 answer, each once. */
export function refusedTechIds(
  details: readonly FieldProblem[] | undefined,
  sentIds: readonly string[],
): string[] {
  const ids = (details ?? []).flatMap((problem) => {
    const at = TECH_PATH.exec(problem.path)?.[1];
    const id = at === undefined ? undefined : sentIds[Number(at)];
    return id === undefined ? [] : [id];
  });
  return [...new Set(ids)];
}
