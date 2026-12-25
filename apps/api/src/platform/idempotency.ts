// Once-only actions (standards/api/http-contract.md): the Idempotency-Key is claimed and answered
// in the action's own transaction, so a retry never runs it twice and a failure keeps no key.
import { createHash } from "node:crypto";
import { err, ok, type Result } from "@jovi/shared";
import { z } from "zod";
import { type Db, isRefusedByDb, type Query } from "./db";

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

async function claimKey(query: Query, scope: OnceScope) {
  const [row] = await query<{ claim: unknown }>(
    "select platform.claim_idempotency_key($1, $2, $3) as claim",
    [scope.businessId, scope.key, scope.requestHash],
  );
  return claimAnswer.parse(row?.claim);
}

async function runAndSave<T>(query: Query, scope: OnceScope, work: () => Promise<T>) {
  const value = await work();
  // $3::text::jsonb: the driver would send a bound string as one JSON string (learnings).
  await query("select platform.save_idempotency_answer($1, $2, $3::text::jsonb)", [
    scope.businessId,
    scope.key,
    JSON.stringify(value),
  ]);
  return value;
}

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
  const claim = await claimKey(query, scope);
  if (claim.outcome !== "new") return claim;
  return { outcome: "first", value: await runAndSave(query, scope, work) };
}

/** Thrown inside a transaction to roll it back, the key claim too, with a refusal code. */
export class Refused<Code extends string = string> extends Error {
  constructor(readonly code: Code) {
    super(code);
  }
}

/** One transaction as the caller: a `Refused` thrown in `work` rolls it back and comes out as its code. */
export async function asCallerOrRefused<T, Code extends string = string>(
  db: Db,
  userId: string,
  work: (query: Query) => Promise<T>,
): Promise<Result<T, Code>> {
  try {
    return ok(await db.asCaller(userId, work));
  } catch (error) {
    if (error instanceof Refused) return err(error.code as Code);
    throw error;
  }
}

export interface OnceSteps<T> {
  /** The action, run the first time only. Its answer is stored. */
  work: (query: Query) => Promise<T>;
  /** Reads the thing as it is now, with the caller's rights of now. `stored` can be up to 24
   * hours old and written by another version: take only ids from it. */
  readAgain: (query: Query, stored: unknown) => Promise<T>;
}

/** `first` is false for a repeat: nothing was written. */
export interface OnceAnswer<T> {
  first: boolean;
  value: T;
}

/**
 * One transaction as the caller that runs `work` once per key; a repeat answers through
 * `readAgain`, so a person who lost a right does not get the details of the first answer (B407).
 * `Code` names what the steps throw in `Refused`.
 */
export function onceAsCaller<T, Code extends string = string>(
  db: Db,
  userId: string,
  scope: OnceScope,
  { work, readAgain }: OnceSteps<T>,
): Promise<Result<OnceAnswer<T>, Code | "idempotency_key_reused" | "not_found">> {
  return asCallerOrRefused(db, userId, async (query) => {
    const claim = await claimKey(query, scope).catch((error: unknown) => {
      // The claim refuses only a caller who is not a member now, e.g. removed after their
      // token was issued: to them the thing does not exist.
      throw isRefusedByDb(error) ? new Refused("not_found") : error;
    });
    if (claim.outcome === "reused") throw new Refused("idempotency_key_reused");
    return claim.outcome === "new"
      ? { first: true, value: await runAndSave(query, scope, () => work(query)) }
      : { first: false, value: await readAgain(query, claim.answer) };
  });
}
