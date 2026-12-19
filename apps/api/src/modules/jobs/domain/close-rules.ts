// Close rules that need no data (spec 2026-12-14-1230-close-confirm-parts).
import type { Cents, PartLine } from "@jovi/shared";

/** Parts cost more than the job: every line counts, whoever paid (B32). Equal is not above. */
export const partsAboveAmount = (
  amountCents: Cents,
  parts: readonly Pick<PartLine, "costCents">[],
): boolean => parts.reduce((sum, part) => sum + part.costCents, 0) > amountCents;
