// Close rules that need no data (spec 2026-12-14-1230-close-confirm-parts).
import type { Cents, PartLine } from "@jovi/shared";

/** Parts cost more than the job: every line counts, whoever paid (B32). Equal is not above. */
export const partsAboveAmount = (
  amountCents: Cents,
  parts: readonly Pick<PartLine, "costCents">[],
): boolean => parts.reduce((sum, part) => sum + part.costCents, 0) > amountCents;

/** The fee and what the customer pays for parts are inside the amount: the job's own line is the rest (B1008). */
export const linesAboveAmount = (
  amountCents: Cents,
  serviceFeeCents: number | undefined,
  parts: readonly Pick<PartLine, "customerCents">[],
): boolean =>
  parts.reduce((sum, part) => sum + (part.customerCents ?? 0), serviceFeeCents ?? 0) > amountCents;
