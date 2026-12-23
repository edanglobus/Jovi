// Who can get a job that waits for a tech (B377), moved from the web's job panel so the phone's
// "Who should take it?" asks the same techs, and New job (B379). Display only: the API decides.
// Spec: agent-os/specs/2026-12-23-1046-who-should-take-it
import type { OfferFilter } from "./contract/dispatch";
import type { FreeTech, JobStatus, TodayTech } from "./contract/jobs";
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

/** The board's techs as New job shows them. */
export interface Techs {
  /** Everyone but the caller. */
  others: TodayTech[];
  /** Those of them free at this moment. */
  freeNow: TodayTech[];
}

/** Who can be picked, and who is free now: taking offers and on no job (B380). */
export function techsOf(techs: readonly TodayTech[], me: string): Techs {
  const others = techs.filter((tech) => tech.id !== me);
  return { others, freeNow: others.filter((tech) => tech.available && tech.now === null) };
}

/** Who an offer asks: these techs, or whom the API finds. */
export type OfferTo = { techIds?: string[]; only?: OfferFilter };

/**
 * All free techs as `sendOffers` gets it; null: nobody is free, so nothing is sent.
 * No `freeTechIds` and not later: there is no board, so it asks everyone who takes offers.
 */
export function offerTo({
  freeTechIds,
  isLater = false,
}: {
  /** The ones the owner saw. */
  freeTechIds?: readonly string[] | undefined;
  /** A chosen time: the API skips who is not free then, and finds them itself with no ids. */
  isLater?: boolean | undefined;
}): OfferTo | null {
  if (!freeTechIds) return isLater ? { only: "free" } : {};
  if (freeTechIds.length === 0) return null;
  // Now is not `free`: a tech shown as "Free until 3:30 PM" is counted on the button, so they get it
  // too. A list for later already looked at the whole length (B499).
  return { techIds: [...freeTechIds], only: isLater ? "free" : "taking_offers" };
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
