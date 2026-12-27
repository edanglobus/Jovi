// Who gets it on New job, the same on the phone and the web (B858, B859): each tech's state, which techs are
// picked together, what the card shows of a long list, and names short enough for a button.
// Spec: agent-os/specs/2026-12-27-1120-new-job-any-order
import type { TechFreeAt } from "./contract/dispatch";
import type { TodayTech } from "./contract/jobs";
import type { Techs } from "./who-takes-it";

/** `off`: takes no offers, now or that day; they can only get a job directly. `unknown`: no answer yet. */
export type TechState = "free" | "busy" | "off" | "unknown";

export interface TechAt {
  tech: TodayTech;
  state: TechState;
  /** What was answered for the chosen time; null for now, or with no answer. */
  thenAnswer: TechFreeAt | null;
}

function stateNow(tech: TodayTech): TechState {
  if (!tech.available) return "off";
  return tech.now === null ? "free" : "busy";
}

function stateThen(then: TechFreeAt | null): TechState {
  if (then === null) return "unknown";
  if (then.offUntil || then.takesOffers === false) return "off";
  return then.isFree ? "free" : "busy";
}

const ORDER: readonly TechState[] = ["free", "unknown", "busy", "off"];

/**
 * Every tech but the caller, free first, else in the API's order. `then`: "now", or the answer for the chosen
 * time; null while it is not known.
 */
export function techsAt(
  { others }: Pick<Techs, "others">,
  then: readonly TechFreeAt[] | "now" | null,
): TechAt[] {
  const rows = others.map((tech): TechAt => {
    if (then === "now") return { tech, state: stateNow(tech), thenAnswer: null };
    const answer = then?.find(({ techId }) => techId === tech.id) ?? null;
    return { tech, state: stateThen(answer), thenAnswer: answer };
  });
  return ORDER.flatMap((state) => rows.filter((row) => row.state === state));
}

export interface PickedTech {
  id: string;
  name: string;
}

/** The most techs `sendOffers` takes. */
export const MAX_OFFERED_TECHS = 50;

/**
 * The picked techs after a press on one. Offers skip a tech who is off, so that one is picked alone. With
 * `MAX_OFFERED_TECHS` picked, one more changes nothing.
 */
export function tapTech(
  picked: readonly PickedTech[],
  tapped: PickedTech,
  isOff: (id: string) => boolean,
): readonly PickedTech[] {
  if (picked.some(({ id }) => id === tapped.id)) return picked.filter(({ id }) => id !== tapped.id);
  if (isOff(tapped.id)) return [tapped];
  const together = picked.filter(({ id }) => !isOff(id));
  return together.length >= MAX_OFFERED_TECHS ? picked : [...together, tapped];
}

/** Up to this many techs all show on the page. */
const ALL_SHOWN = 5;
/** Of a longer list: the first ones, and as many more that are picked. */
const FIRST_SHOWN = 3;

/** The techs on the page, and how many picked ones are only in the list behind it. */
export function techsOnPage<Row extends { tech: { id: string } }>(
  rows: readonly Row[],
  pickedIds: readonly string[],
): { shown: readonly Row[]; hasMore: boolean; pickedInList: number } {
  if (rows.length <= ALL_SHOWN) return { shown: rows, hasMore: false, pickedInList: 0 };
  const isPicked = ({ tech }: Row) => pickedIds.includes(tech.id);
  const shown = [
    ...rows.slice(0, FIRST_SHOWN),
    ...rows.slice(FIRST_SHOWN).filter(isPicked).slice(0, FIRST_SHOWN),
  ];
  const pickedInList = rows.filter((row) => isPicked(row) && !shown.includes(row)).length;
  return { shown, hasMore: true, pickedInList };
}

/** "Chris", or "Chris W." when another one of `names` starts the same way. */
export function shortName(name: string, names: readonly string[]): string {
  const [first = name, ...rest] = name.trim().split(/\s+/);
  const isShared = names.filter((one) => one.trim().split(/\s+/)[0] === first).length > 1;
  const last = rest.at(-1)?.[0];
  return isShared && last ? `${first} ${last}.` : first;
}

export type MissingPart = "phone" | "address" | "jobType" | "questions" | "time" | "who";

/** The first part a job still needs, from the form's problems (by request field); null: it can be sent. */
export function missingPart(
  problems: Readonly<Record<string, unknown>>,
  isWhoMissing: boolean,
): MissingPart | null {
  if ("phone" in problems) return "phone";
  if ("address" in problems) return "address";
  if ("jobTypeId" in problems) return "jobType";
  if (Object.keys(problems).some((path) => path.startsWith("customFields."))) return "questions";
  if ("scheduledAt" in problems) return "time";
  return isWhoMissing ? "who" : null;
}
