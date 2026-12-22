// Postgres side of push receipts: messaging.* functions (migration 20261222160300, B360). All as
// the system: the queue item has no caller.
import { z } from "zod";
import type { Db } from "../../../../platform/db";
import type { PushTicketsRepo } from "../../application/ports";

const dueAnswer = z.array(z.string()).nullable();
const settleAnswer = z.object({ forgotten: z.number().int(), expired: z.number().int() });

export function createPushTicketsRepo(db: Db): PushTicketsRepo {
  return {
    due: (businessId, max) =>
      db.asSystem(async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select messaging.due_push_tickets($1, $2) as answer",
          [businessId, max],
        );
        return dueAnswer.parse(row?.answer) ?? [];
      }),
    settle: (businessId, done, gone) =>
      db.asSystem(async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select messaging.settle_push_tickets($1, $2, $3) as answer",
          [businessId, done, gone],
        );
        return settleAnswer.parse(row?.answer);
      }),
  };
}
