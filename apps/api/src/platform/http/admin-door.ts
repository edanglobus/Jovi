// The admin door (B680, ADR 0025): an admin's row, then a 2-step code at most 12 hours old.
// The API asks here, the database asks again in platform.check_admin.
import type { MiddlewareHandler } from "hono";
import { z } from "zod";
import { type Db, isConnectionLost, type Query } from "../db";
import { AppError, forbidden, notFound } from "../errors";
import { notSignedIn } from "./auth";
import type { AppEnv } from "./context";
import type { Caller } from "./token";

const CODE_GOOD_MS = 12 * 3_600_000;

/** The words of a path that does not exist (errors.ts), so nobody learns there is an admin page. */
const notAdmin = () => notFound("not_found", "No such route");
const secondStepNeeded = () =>
  forbidden("second_step_needed", "Enter the code from your authenticator app");

const hasFreshCode = ({ codeAt }: Caller) =>
  codeAt !== undefined && Date.now() - codeAt.getTime() <= CODE_GOOD_MS;

async function isAdmin(db: Db, { userId }: Caller): Promise<boolean> {
  try {
    const [row] = await db.asCaller(userId, (query) =>
      query<{ is_admin: boolean }>("select platform.is_admin() as is_admin"),
    );
    return row?.is_admin === true;
  } catch (error) {
    if (!isConnectionLost(error)) throw error;
    // A read, so it is safe to try again.
    throw new AppError({
      kind: "unavailable",
      code: "database_unavailable",
      message: "Try again in a moment",
      cause: error,
    });
  }
}

/** Stands before every path under /v1/admin, so a new admin route can't forget it. */
export function adminDoor(db: Db): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const caller = c.get("caller");
    if (!caller) throw notSignedIn();
    if (!(await isAdmin(db, caller))) throw notAdmin();
    if (!hasFreshCode(caller)) throw secondStepNeeded();
    await next();
  };
}

const uuid = z.uuid();

/** The database's own words of a refusal: mapDbError keeps the Postgres error as the cause. */
const refusalOf = (error: unknown) =>
  error instanceof AppError && error.code === "permission_denied" && error.cause instanceof Error
    ? error.cause.message
    : undefined;

/**
 * Runs an admin's database work as the caller, with the session id that platform.check_admin needs.
 * Null when the token has no good one: the database then refuses. Its two refusals become 404 and 403.
 */
export async function asAdmin<T>(
  db: Db,
  caller: Caller,
  work: (query: Query, sessionId: string | null) => Promise<T>,
): Promise<T> {
  const sessionId = uuid.safeParse(caller.sessionId).data ?? null;
  try {
    return await db.asCaller(caller.userId, (query) => work(query, sessionId));
  } catch (error) {
    const refusal = refusalOf(error);
    if (refusal === "not_admin") throw notAdmin();
    if (refusal === "second_step_needed") throw secondStepNeeded();
    throw error;
  }
}
