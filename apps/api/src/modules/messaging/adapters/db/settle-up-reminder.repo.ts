// Postgres side of SettleUpReminderRepo: messaging.settle_up_reminder (migration 20270101110000,
// B809). Runs with no caller: the queue worker.
import { centsSchema } from "@jovi/shared";
import { z } from "zod";
import type { Db } from "../../../../platform/db";
import type { SettleUpReminderAnswer, SettleUpReminderRepo } from "../../application/ports";
import { sentRow } from "./notifications.repo";

const openBalance = z
  .object({ tech_id: z.uuid(), tech_name: z.string().nullable(), balance_cents: centsSchema })
  .transform((b) => ({
    techId: b.tech_id,
    techName: b.tech_name,
    balanceCents: b.balance_cents,
  }));

const reminderAnswer: z.ZodType<SettleUpReminderAnswer, unknown> = z.discriminatedUnion("outcome", [
  z.object({
    outcome: z.literal("ok"),
    businessName: z.string(),
    balances: z.array(openBalance),
    notifications: z.array(sentRow),
  }),
  z.object({ outcome: z.literal("skipped"), reason: z.enum(["not_today", "day_changed"]) }),
]);

export function createSettleUpReminderRepo(db: Db): SettleUpReminderRepo {
  return {
    send: (businessId, day) =>
      db.asSystem(async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select messaging.settle_up_reminder($1, $2) as answer",
          [businessId, day],
        );
        return reminderAnswer.parse(row?.answer);
      }),
  };
}
