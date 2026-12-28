// Postgres side of push tokens: messaging.* functions (migrations 20261222150000, B73,
// and 20261224070000, B512).
// Save and remove run as the caller; tokensOf, forget and keepTickets (B360) as the system
// (sending has no caller).
import { z } from "zod";
import type { PushDevices } from "../../../../integrations/push";
import type { Db } from "../../../../platform/db";
import type { PushTokensRepo } from "../../application/ports";

const tokensAnswer = z.array(z.string()).nullable();

export function createPushTokensRepo(db: Db): PushTokensRepo {
  return {
    register: (userId, token, sessionId) =>
      db.asCaller(userId, async (query) => {
        await query("select messaging.register_push_token($1, $2)", [token, sessionId]);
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
    // jsonb [{ id, token }]: the SQL finds each token's row and the notification's business.
    keepTickets: (notificationId, tickets) =>
      db.asSystem(async (query) => {
        await query("select messaging.keep_push_tickets($1, $2::text::jsonb)", [
          notificationId,
          JSON.stringify(tickets.map(({ ticketId, token }) => ({ id: ticketId, token }))),
        ]);
      }),
  };
}
