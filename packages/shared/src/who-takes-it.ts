// Who can get a job that waits for a tech (B377), moved from the web's job panel so the phone's
// "Who should take it?" asks the same techs, and New job (B379). Display only: the API decides.
// Spec: agent-os/specs/2026-12-23-1046-who-should-take-it
import type { OfferFilter, TechFreeAt } from "./contract/dispatch";
import {
  type FreeTech,
  type JobStatus,
  jobLengthMinutesSchema,
  type TodayTech,
} from "./contract/jobs";
import type { FieldProblem } from "./errors";

/** Not taken yet: it can still be assigned or offered. */
export const waitsForTech = (status: JobStatus): boolean =>
  status === "new" || status === "offered";

/** Free for the job's time, not off that day, and not the one who holds it. */
export const isFreeTech = (tech: FreeTech): boolean =>
  !tech.current && tech.overlapMinutes === 0 && tech.offUntil === undefined;

/** Free techs first, else in the API's order. */
export const freeFirst = (techs: readonly FreeTech[]): FreeTech[] => [
  ...techs.filter(isFreeTech),
  ...techs.filter((tech) => !isFreeTech(tech)),
];

/** When the last job in the way ends, in ms; null: nothing is in the way, or when is not known. */
const clearAt = ({ clashes }: FreeTech): number | null =>
  clashes.length === 0
    ? null
    : Math.max(...clashes.map(({ start, minutes }) => Date.parse(start) + minutes * 60_000));

/** Who can go first is on top (B957): free for the job, then by when they get free, a day off last. The person
 * themselves stands after whoever can go just as soon; else the API's order. */
export function soonestFirst(techs: readonly FreeTech[], me: string | null): FreeTech[] {
  const waits = (tech: FreeTech) => {
    if (isFreeTech(tech)) return 0;
    return tech.offUntil ? Number.MAX_VALUE : (clearAt(tech) ?? Number.MAX_SAFE_INTEGER);
  };
  return [...techs].sort(
    (a, b) => waits(a) - waits(b) || Number(a.id === me) - Number(b.id === me),
  );
}

export type WhenFree = { when: "now" } | { when: "at" | "from"; time: Date };

/** When a tech can go to a job that starts then. Null: a day off, or not known: then say what is in the way. */
export function whenFree(tech: FreeTech, start: string, now: Date): WhenFree | null {
  if (tech.offUntil || tech.current) return null;
  // A job for now started when it was made.
  if (isFreeTech(tech)) {
    return Date.parse(start) <= now.getTime()
      ? { when: "now" }
      : { when: "at", time: new Date(start) };
  }
  const end = clearAt(tech);
  return end !== null && end > now.getTime() ? { when: "from", time: new Date(end) } : null;
}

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

/** A chosen start (UTC) and length, as `listTechsFreeAt` is asked. */
export interface LaterTime {
  start: string;
  minutes: number;
}

/** The chosen time and length once both can be asked about; null: now, not whole, or passed (B499). */
export function laterTime(
  draft: {
    when: "now" | "today" | "scheduled";
    scheduledAt: string | null;
    /** Undefined: no job type yet, so the length is not known. */
    minutes: number | undefined;
  },
  now: Date,
): LaterTime | null {
  const { when, scheduledAt } = draft;
  if (when === "now" || !scheduledAt || Date.parse(scheduledAt) <= now.getTime()) return null;
  const minutes = jobLengthMinutesSchema.safeParse(draft.minutes);
  return minutes.success ? { start: scheduledAt, minutes: minutes.data } : null;
}

/** Who gets an offer for a chosen time: the board's techs, in its order, who are free then. */
export const freeThen = (others: readonly TodayTech[], then: readonly TechFreeAt[]): TodayTech[] =>
  others.filter((tech) =>
    then.some((one) => one.techId === tech.id && one.isFree && one.takesOffers !== false),
  );

/** The longest a timer can wait; a longer one fires at once. */
const MAX_WAIT_MS = 2 ** 31 - 1;

/** How long a timer waits for this UTC time; null: none, or it has passed. A far one needs another wait. */
export function waitUntil(time: string | null, now: Date): number | null {
  const wait = time === null ? 0 : Date.parse(time) - now.getTime();
  return wait > 0 ? Math.min(wait, MAX_WAIT_MS) : null;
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
