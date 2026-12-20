// Resend to (B297, design jobs-resend-pick-techs 223:12143): the owner picks which techs get
// the offer push again. The rows, their order and words, the main button and which picks a 400
// refused. Plain so it is tested in node; the hook and view only keep state and show.
// Spec: agent-os/specs/2026-12-20-2033-resend-pick-techs
import type { FieldProblem, FreeTech, JobOpenOffer } from "@jovi/shared";
import { t } from "../../i18n";
import { rangeText } from "../ui";
import { ageText } from "./offers";

export interface ResendRow {
  id: string;
  name: string;
  /** "Has the offer · sent 12 min ago", "Free then · gets a new offer", "Busy then · …". */
  detail: string;
  /** Busy techs can still be picked; only one the API refused cannot. */
  pickable: boolean;
}

type RowsInput = {
  techs: readonly FreeTech[];
  openOffers: readonly JobOpenOffer[];
  /** The signed-in person: never listed (Resend never offered the caller). */
  callerId: string | null;
  timeZone: string;
  now: Date;
  /** Techs a send was refused for (400 `techIds.<n>`). */
  refused?: readonly string[];
};

function detailOf(tech: FreeTech, offer: JobOpenOffer | undefined, input: RowsInput): string {
  if (offer) return t("jobs.resend.hasOffer", { age: ageText(offer.sentAt, input.now) });
  const clash = tech.clashes[0];
  if (clash) {
    return t("jobs.resend.busy", {
      range: rangeText(clash.start, clash.minutes, input.timeZone),
    });
  }
  return t("jobs.resend.free");
}

/** Techs holding an open offer first, in `openOffers` order, then the rest in the API's order. */
export function resendRows(input: RowsInput): ResendRow[] {
  const { techs, openOffers, callerId, refused = [] } = input;
  const offerOf = (id: string) => openOffers.find((offer) => offer.techId === id);
  const rank = (tech: FreeTech) => {
    const at = openOffers.findIndex((offer) => offer.techId === tech.id);
    return at === -1 ? openOffers.length : at;
  };
  return techs
    .filter((tech) => tech.id !== callerId)
    .map((tech, order) => ({ tech, order }))
    .sort((a, b) => rank(a.tech) - rank(b.tech) || a.order - b.order)
    .map(({ tech }) =>
      refused.includes(tech.id)
        ? { id: tech.id, name: tech.name, detail: t("jobs.resend.refused"), pickable: false }
        : {
            id: tech.id,
            name: tech.name,
            detail: detailOf(tech, offerOf(tech.id), input),
            pickable: true,
          },
    );
}

/** "Resend to 2"; off with none picked or while sending. */
export const resendButton = (
  picked: number,
  sending: boolean,
): { label: string; disabled: boolean } => ({
  label: t("jobs.resend.send", { count: picked }),
  disabled: picked === 0 || sending,
});

/** The picked ids in row order, as they are sent. */
export const pickedInOrder = (rows: readonly ResendRow[], picked: readonly string[]): string[] =>
  rows.flatMap((row) => (picked.includes(row.id) ? [row.id] : []));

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
