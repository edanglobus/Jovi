// What an offer says about the money (B898): the tech's own part, split as the close would.
// Spec: agent-os/specs/2026-12-28-1400-servlex-look
import type { OfferView } from "@jovi/shared";
import { percentOf, splitQuote } from "../../ledger";
import type { OfferMoney, OfferRead } from "./ports";

/** An owner's own job has no split: all of it is theirs. */
function keepOf(money: OfferMoney, priceCents: number, partsCents: number): number {
  const split = splitQuote({ ...money, priceCents, partsCents, techPercent: percentOf(money) });
  return money.techOwns ? split.businessKeepsCents : split.techCutCents;
}

/** The range opens to the next $5, so it never says what one past job cost. */
const RANGE_STEP_CENTS = 500;
const down = (cents: number): number => Math.floor(cents / RANGE_STEP_CENTS) * RANGE_STEP_CENTS;
const up = (cents: number): number => Math.ceil(cents / RANGE_STEP_CENTS) * RANGE_STEP_CENTS;

export function offerOf({ money, ...offer }: OfferRead): OfferView {
  if (!money) {
    return { ...offer, priceCents: null, keepPercent: null, keepCents: null, usualKeep: null };
  }
  const { priceCents, partsCents, usual } = money;
  return {
    ...offer,
    priceCents,
    keepPercent: money.techOwns ? 100 : percentOf(money),
    keepCents: priceCents === null ? null : keepOf(money, priceCents, partsCents),
    usualKeep:
      priceCents === null && usual
        ? {
            fromCents: down(keepOf(money, usual.fromCents, 0)),
            toCents: up(keepOf(money, usual.toCents, 0)),
          }
        : null,
  };
}
