// Once-only actions (standards/api/http-contract.md): the Idempotency-Key is claimed and answered
// in the action's own transaction, so a retry gets the first answer and a failure keeps no key.
import { createHash } from "node:crypto";
import { z } from "zod";
import type { Query } from "./db";

export interface OnceScope {
  businessId: string;
  key: string;
  requestHash: string;
}

export type OnceOutcome<T> =
  | { outcome: "first"; value: T }
  | { outcome: "repeat"; answer: unknown }
  | { outcome: "reused" };

const claimAnswer = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("new") }),
  z.object({ outcome: z.literal("repeat"), answer: z.unknown() }),
  z.object({ outcome: z.literal("reused") }),
]);

/** SHA-256 (hex) of a route and its parsed request, so "same key, other request" is caught. */
export const requestHash = (routeId: string, request: unknown) =>
  createHash("sha256")
    .update(JSON.stringify([routeId, request]))
    .digest("hex");

/**
 * Runs `work` once per key, inside `asCaller`. A repeat gets the first answer without running it;
 * the same key with another request is reused. `work` must throw to refuse: the throw rolls the
 * transaction back, the claim with it, so the caller can fix the request and send it again.
 */
export async function onceOnly<T>(
  query: Query,
  scope: OnceScope,
  work: () => Promise<T>,
): Promise<OnceOutcome<T>> {
  const [row] = await query<{ claim: unknown }>(
    "select platform.claim_idempotency_key($1, $2, $3) as claim",
    [scope.businessId, scope.key, scope.requestHash],
  );
  const claim = claimAnswer.parse(row?.claim);
  if (claim.outcome !== "new") return claim;
  const value = await work();
  // $3::text::jsonb: the driver would send a bound string as one JSON string (learnings).
  await query("select platform.save_idempotency_answer($1, $2, $3::text::jsonb)", [
    scope.businessId,
    scope.key,
    JSON.stringify(value),
  ]);
  return { outcome: "first", value };
}
