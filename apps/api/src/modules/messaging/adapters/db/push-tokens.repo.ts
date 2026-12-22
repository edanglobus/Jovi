// Postgres side of push tokens: messaging.* functions (migration 20261222150000, B73).
// Save and remove run as the caller; tokensOf and forget as the system (sending has no caller).
import { z } from "zod";
import type { PushDevices } from "../../../../integrations/push";
import type { Db } from "../../../../platform/db";
import type { PushTokensRepo } from "../../application/ports";

const tokensAnswer = z.array(z.string()).nullable();

export function createPushTokensRepo(db: Db): PushTokensRepo {
  return {
    register: (userId, token) =>
      db.asCaller(userId, async (query) => {
        await query("select messaging.register_push_token($1)", [token]);
      }),
    remove: (userId, token) =>
      db.asCaller(userId, async (query) => {
        await query("select messaging.remove_push_token($1)", [token]);
      }),
  };
}

/** The push integration's PushDevices, kept by messaging. */
export function createPushDevices(db: Db): PushDevices {
  return {
    tokensOf: (userId) =>
      db.asSystem(async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select messaging.push_tokens_of($1) as answer",
          [userId],
        );
        return tokensAnswer.parse(row?.answer) ?? [];
      }),
    forget: (tokens) =>
      db.asSystem(async (query) => {
        await query("select messaging.forget_push_tokens($1)", [tokens]);
      }),
  };
}
