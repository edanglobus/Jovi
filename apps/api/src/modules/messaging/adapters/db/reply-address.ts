// Postgres side of ReplyAddress: messaging.reply_address (migration 20261227130000, B722).
import { customerEmailSchema } from "@jovi/shared";
import type { Db } from "../../../../platform/db";
import type { Logger } from "../../../../platform/logger";
import type { ReplyAddress } from "../../application/customer-email";

/** Throws on a database error. A strange saved address counts as none: it must not stop a receipt. */
export const createReplyAddress =
  (db: Db, logger: Logger): ReplyAddress =>
  async (businessId) => {
    const [row] = await db.asSystem((query) =>
      query<{ reply_address: string | null }>(
        "select messaging.reply_address($1) as reply_address",
        [businessId],
      ),
    );
    const saved = row?.reply_address ?? null;
    if (saved === null) return null;
    const address = customerEmailSchema.safeParse(saved);
    if (address.success) return address.data;
    // Never the value: it is the owner's login email.
    logger.warn("reply address not usable", { businessId });
    return null;
  };
